/*
 * How a source's data is loaded in the main thread (a code source's load(), an HTTP source's
 * requests): one place for the time limit, coalescing, the load limits, the kept data and the last
 * good data, so every kind of source behaves the same.
 *
 * - Time limit: the load's signal is aborted at `timeMs`; the call answers SOURCE_UNAVAILABLE
 *   (retryable) or last good data. A load that ignores the abort runs on and keeps its slot until it
 *   ends; its result is kept under its key, unless a refusal was recorded for that key meanwhile.
 * - A caller's own wait (`wait`, the rows route's rest.records.loadMs): the caller stops waiting
 *   then, as one that went away (the load is aborted once nobody waits for it), and its call answers
 *   as for the time limit: last good data, else SOURCE_UNAVAILABLE (retryable).
 * - Coalescing: one load in flight per key; callers with the same key share it.
 * - Load limits: at most LOAD_LIMITS.perSource loads in flight per source, LOAD_LIMITS.perIdentity of
 *   them for one identity, so one person trying many values cannot take every slot.
 * - Kept data (sources/cache.js): reused while the source's version is the same, or for `ttl` seconds.
 * - Last good data: after a transient failure only (this module's time limit, a network error, a
 *   SourceError with transient: true), for at most `maxStale` seconds. Any other failure answers at
 *   once and drops what was kept for its key, so a lost access is never covered by the cache.
 *
 * A key of null (a caller without an identity) keeps nothing, shares no load and gets no last good
 * data. A source's own errors never reach a caller with their words: a SourceError gives its code and
 * its publicMessage (shown only for codes below 500), anything else is SOURCE_UNAVAILABLE.
 */

import { LOAD_CACHE, OWNER_SHARE, createLoadCache } from "./cache.js";
import { SourceError, isOwnError, isTimeLimit, isTransient, kindOf, sourceFailure, timeLimitError, unavailable, waitFields } from "./errors.js";

export { PUBLIC_MESSAGE_MAX, SOURCE_ERROR_CODES, SOURCE_REASONS, SourceError, TRANSIENT_STATUSES, isOwnError, isTransient, ownError, sourceFailure } from "./errors.js";

/** How many loads run at once per source, and per identity within a source. */
export const LOAD_LIMITS = Object.freeze({ perSource: 4, perIdentity: 2 });

/** What a caller that went away gets (nobody reads it): its signal's reason, or an AbortError. */
const callerGone = (signal) => (signal.reason instanceof Error ? signal.reason : new DOMException("the caller went away", "AbortError"));

/** A source's failure inside a shared load: each caller turns it into its own answer (sourceFailure, with its request id). */
class LoadFailure {
    /** @param {unknown} error */
    constructor(error) {
        this.error = error;
    }
}

/**
 * Runs `run` with the caller's signal and one that fires after `wait.ms`; when that one ends it (not
 * the caller), `onLimit` answers with the wait's error, marked as the time limit's with its setting.
 * @template T
 * @param {{ ms: number, setting: string }} wait
 * @param {AbortSignal | undefined} callerSignal
 * @param {(signal: AbortSignal) => Promise<T>} run
 * @param {(error: Error) => T} onLimit
 * @returns {Promise<T>}
 */
async function within(wait, callerSignal, run, onLimit) {
    const limit = new AbortController();
    const timer = setTimeout(() => limit.abort(timeLimitError(`the caller waited ${wait.ms} ms for the load (${wait.setting})`, wait.setting)), wait.ms);
    try {
        return await run(callerSignal ? AbortSignal.any([callerSignal, limit.signal]) : limit.signal);
    } catch (e) {
        if (e === limit.signal.reason && !callerSignal?.aborted) {
            return onLimit(/** @type {Error} */ (e));
        }
        throw e;
    } finally {
        clearTimeout(timer);
    }
}

/** A time in ms as a dataAsOf-like text, for stale.since. */
const isoOf = (ms) => new Date(Math.floor(ms / 1000) * 1000).toISOString().replace(".000Z", "Z");

/** @typedef {{ value: any, version: string | null, loadedAt: number, order: number }} Kept  a kept load: its value, the version it was loaded at, when, and its place in the order loads started */

/** How often a source too large to keep is said in the log, in ms. */
const TOO_LARGE_EVERY = 3_600_000;

/** Bytes as MiB with one decimal. */
const mib = (bytes) => (bytes / 1_048_576).toFixed(1);

/** The most keys whose last refusal is remembered (for late results of loads over the time limit). */
const REFUSALS = 1024;

/**
 * The key of a load runner's look for tests (test/code-sources.test.js): `runner[LOAD_HOOKS](listener)`
 * calls the listener with each LoadEvent as it happens and returns the function that stops it. Tests
 * wait for these instead of a fixed time. Not exported by the package.
 */
export const LOAD_HOOKS = Symbol("pivotkit.loadHooks");

/**
 * What a load runner did:
 * - `join`: a caller waits for a load, a new one or one in flight.
 * - `freed`: a load ended and gave back its slot, also one that ignored its abort.
 * - `settled`: a load's prepared value was kept or not (`late`: a result after the time limit).
 * @typedef {{ type: "join", key: string | null, source: string } | { type: "freed", source: string } | { type: "settled", key: string | null, kept: boolean, late: boolean }} LoadEvent
 */

/**
 * A loader of data with its own cache, loads in flight and refusals. The server has one
 * (`runLoad`); tests make their own.
 * @param {{ cache?: ReturnType<typeof createLoadCache>, limits?: Partial<typeof LOAD_LIMITS> }} [parts]
 */
export function createLoadRunner(parts = {}) {
    /** @type {{ get(key: string): Kept | undefined, set(key: string, value: Kept, about: { identity: string, bytes: number }): void, delete(key: string): void, size(): { entries: number, bytes: number }, limit(): number, resize(bytes: number): void }} */
    const cache = /** @type {any} */ (parts.cache ?? createLoadCache());
    const limits = { ...LOAD_LIMITS, ...(parts.limits ?? {}) };
    /** @type {Set<{ bytes: number }>} the sizes the open contexts asked for */
    const claims = new Set();
    /** @typedef {{ controller: AbortController, waiting: number, cancelled: boolean, work: Promise<any> }} Shared  a load in flight with the callers waiting for it */
    /** @type {Map<string, Shared>} loads in flight by key */
    const inflight = new Map();
    /** @type {Map<string, number>} when each key was last refused */
    const refusedAt = new Map();
    /** The order of loads and refusals (a counter: two in one millisecond still have an order). */
    let ticks = 0;
    /** @type {Map<string, { total: number, by: Map<string, number> }>} loads running per source, per identity */
    const running = new Map();
    /** @type {Map<string, number>} when each source was last said to be too large to keep */
    const tooLargeAt = new Map();
    /** @type {Set<(event: LoadEvent) => void>} the tests' listeners (LOAD_HOOKS) */
    const listeners = new Set();
    /**
     * Tells the listeners. A listener that throws breaks no load: its error is thrown again on a
     * microtask, where it comes up as an uncaught exception and fails the test.
     * @param {LoadEvent} event
     */
    const emit = (event) => {
        for (const listener of listeners) {
            try {
                listener(event);
            } catch (e) {
                queueMicrotask(() => {
                    throw e;
                });
            }
        }
    };


    const refuse = (key) => {
        cache.delete(key);
        refusedAt.delete(key);
        refusedAt.set(key, ++ticks);
        if (refusedAt.size > REFUSALS) {
            refusedAt.delete(/** @type {string} */ (refusedAt.keys().next().value));
        }
    };

    const slotsOf = (source) => {
        if (!running.has(source)) {
            running.set(source, { total: 0, by: new Map() });
        }
        return /** @type {{ total: number, by: Map<string, number> }} */ (running.get(source));
    };
    const take = (source, bucket) => {
        const slots = slotsOf(source);
        slots.total++;
        slots.by.set(bucket, (slots.by.get(bucket) ?? 0) + 1);
    };
    const give = (source, bucket) => {
        const slots = slotsOf(source);
        slots.total--;
        const left = (slots.by.get(bucket) ?? 1) - 1;
        if (left > 0) {
            slots.by.set(bucket, left);
        } else {
            slots.by.delete(bucket);
        }
        if (slots.total <= 0) {
            running.delete(source);
        }
        emit({ type: "freed", source });
    };

    /**
     * Loads data, or reuses what is kept.
     * @template R, V
     * @param {string | null} key  canonical JSON of what decides the data (sources/keys.js); null: nothing is kept or shared
     * @param {(signal: AbortSignal) => Promise<R>} load  the source's load; its errors are the source's own
     * @param {object} how
     * @param {(raw: R, signal: AbortSignal | undefined) => V | Promise<V>} how.prepare  pivotkit's work on what the load gave (limits, encoding, reading a CSV answer in a worker), outside the source's timeMs; `signal` fires when every caller went away (none for a late result); errors it marks with ownError pass as they are, any other is the source's failure
     * @param {string} how.source  the source (its load limits); unique per configured source
     * @param {string} how.label  how the log names the source (its id)
     * @param {string} how.bucket  whose load it is, for the load limits (an identity, or the client's name without one)
     * @param {string} how.owner  whose kept data it is, for the cache's bounds per owner
     * @param {number} how.timeMs
     * @param {number | null} [how.ttl]  seconds a load is reused (null: only while its version is the same)
     * @param {number} how.maxStale  seconds last good data may stand in (0: never)
     * @param {(() => unknown) | null} [how.version]  the source's version, called at once on every call (not awaited): kept data is reused while it is the same; null from it keeps nothing fresh
     * @param {(value: V) => number} how.sizeOf  the bytes a value takes in the cache
     * @param {any} how.log  the server's log
     * @param {AbortSignal} [how.signal]  the caller's own (a request that went away): a shared load is aborted only when every caller waiting for it went away
     * @param {{ ms: number, setting: string }} [how.wait]  the most this caller waits for a load, below timeMs (setting: its name, for the log); then it leaves the load as one that went away, and the call answers as for the time limit
     * @returns {Promise<{ value: V, stale: { since: string } | null }>}
     */
    async function runLoad(key, load, how) {
        try {
            // a caller's own wait leaves the load as a caller that went away, and answers as its time limit
            return await (how.wait ? within(how.wait, how.signal, (signal) => attempt(key, load, { ...how, signal }), (e) => failed(key, e, how)) : attempt(key, load, how));
        } catch (e) {
            // made here, in the caller's own request, so its id is the caller's even for a shared load
            throw e instanceof LoadFailure ? sourceFailure(e.error) : e;
        }
    }

    /** runLoad's work; a source's failure comes out as a LoadFailure. */
    async function attempt(key, load, how) {
        if (how.signal?.aborted) {
            throw callerGone(how.signal);
        }
        let version = null;
        if (how.version) {
            try {
                // called at once, never awaited: a promise is no version (it would never change)
                const given = how.version();
                if (given !== null && typeof given === "object" && typeof (/** @type {any} */ (given).then) === "function") {
                    // its rejection is handled here, or it would end the process as unhandled
                    Promise.resolve(given).then(undefined, () => undefined);
                    throw new TypeError("version() returns a value, not a promise");
                }
                version = given === null || given === undefined ? null : (JSON.stringify(given) ?? null);
            } catch (e) {
                return failed(key, e, how);
            }
        }
        const kept = key !== null ? cache.get(key) : undefined;
        if (kept && freshOf(kept, version, how.ttl)) {
            return { value: kept.value, stale: null };
        }
        let shared = key !== null ? inflight.get(key) : undefined;
        if (!shared) {
            const slots = running.get(how.source);
            if ((slots?.total ?? 0) >= limits.perSource || (slots?.by.get(how.bucket) ?? 0) >= limits.perIdentity) {
                how.log.warn(`the source ${how.label} has too many loads running; a call was refused`, { source: how.label });
                throw unavailable(1);
            }
            shared = start(key, load, how, version);
            if (key !== null) {
                const own = shared;
                inflight.set(key, own);
                own.work.finally(() => inflight.get(key) === own && inflight.delete(key)).catch(() => undefined);
            }
        }
        const joined = join(shared, key, how.signal);
        emit({ type: "join", key, source: how.source });
        return joined;
    }

    /**
     * Waits for a load as one of its callers. A caller whose signal fires stops waiting; the load is
     * aborted only when every caller waiting for it went away, and that is no failure of the source.
     */
    function join(shared, key, signal) {
        if (!signal) {
            shared.waiting++;
            return shared.work.finally(() => shared.waiting--);
        }
        if (signal.aborted) {
            return Promise.reject(callerGone(signal));
        }
        shared.waiting++;
        return new Promise((resolve, reject) => {
            const leave = () => {
                shared.waiting--;
                reject(callerGone(signal));
                if (shared.waiting === 0) {
                    shared.cancelled = true;
                    if (key !== null && inflight.get(key) === shared) {
                        inflight.delete(key);
                    }
                    shared.controller.abort(new DOMException("every caller went away", "AbortError"));
                }
            };
            signal.addEventListener("abort", leave, { once: true });
            shared.work.then(
                (value) => {
                    signal.removeEventListener("abort", leave);
                    // a caller that left was counted out by leave already
                    shared.waiting -= signal.aborted ? 0 : 1;
                    resolve(value);
                },
                (e) => {
                    signal.removeEventListener("abort", leave);
                    shared.waiting -= signal.aborted ? 0 : 1;
                    reject(e);
                }
            );
        });
    }

    /** Starts a load with its time limit and slot: { work, controller, waiting, cancelled }. */
    function start(key, load, how, version) {
        const shared = { controller: new AbortController(), waiting: 0, cancelled: false, work: /** @type {Promise<any>} */ (Promise.resolve()) };
        shared.work = run(shared, key, load, how, version);
        // a caller that went away does not wait for the result; nobody else may see its failure
        shared.work.catch(() => undefined);
        return shared;
    }

    /** The load itself. */
    async function run(shared, key, load, how, version) {
        const order = ++ticks;
        const { controller } = shared;
        take(how.source, how.bucket);
        const loading = Promise.resolve().then(() => load(controller.signal));
        // a load still running long after its time limit ignores the signal: it keeps its slot until
        // it ends (the operator restarts a host whose loads hang), and the log says so once
        const hung = setTimeout(() => how.log.warn(`the source ${how.label} still holds a load slot ${2 * how.timeMs} ms after it started: its load ignores the abort signal`, { source: how.label }), 2 * how.timeMs);
        hung.unref?.();
        // the slot is the load's until it really ends, also when it ignores the abort
        loading.then(
            () => (clearTimeout(hung), give(how.source, how.bucket)),
            () => (clearTimeout(hung), give(how.source, how.bucket))
        );
        /** @type {ReturnType<typeof setTimeout> | undefined} */
        let timer;
        const limit = new Promise((_, reject) => {
            timer = setTimeout(() => {
                reject(timeLimitError(`the source took longer than ${how.timeMs} ms`));
                controller.abort(new DOMException(`the source took longer than ${how.timeMs} ms`, "TimeoutError"));
            }, how.timeMs);
        });
        let raw;
        try {
            raw = await Promise.race([loading, limit]);
        } catch (e) {
            if (shared.cancelled) {
                // every caller went away: not the source's failure, nothing is refused or dropped
                throw unavailable();
            }
            if (isTimeLimit(e)) {
                how.log.warn(`the source ${how.label} took longer than ${how.timeMs} ms (timeMs); its load was aborted`, { source: how.label, cause: "timeout", upstreamMs: how.timeMs });
                // a late result is kept for the next call, unless the key was refused meanwhile or a
                // later load is kept already
                loading.then(
                    (late) => {
                        if (key !== null && mayKeep(key, order)) {
                            keep(key, late, how, version, order);
                        } else {
                            emit({ type: "settled", key, kept: false, late: true });
                        }
                    },
                    () => emit({ type: "settled", key, kept: false, late: true })
                );
            }
            return failed(key, e, how);
        } finally {
            clearTimeout(timer);
        }
        let value;
        let kept = false;
        try {
            // the load's signal: a read whose callers all went away stops
            value = await how.prepare(raw, controller.signal);
        } catch (e) {
            try {
                if (shared.cancelled) {
                    throw unavailable();
                }
                if (isOwnError(e)) {
                    throw e;
                }
                // the host's code ran while its data was read (a getter): the source's failure
                return failed(key, e, how);
            } finally {
                emit({ type: "settled", key, kept, late: false });
            }
        }
        // prepare may wait (a CSV answer read in a worker): every caller may have gone, the key
        // been refused or a later load kept meanwhile, and then this value is not kept
        if (key !== null && !shared.cancelled && mayKeep(key, order)) {
            kept = remember(key, value, how, version, order);
        }
        emit({ type: "settled", key, kept, late: false });
        return { value, stale: null };
    }

    /** Whether a load (its `order`) may still be kept: no refusal since it started and no load kept that started later. */
    function mayKeep(key, order) {
        return !((refusedAt.get(key) ?? 0) > order) && !((cache.get(key)?.order ?? 0) > order);
    }

    /**
     * Prepares a late load's result and keeps it, unless the key was refused or a later load kept
     * while it was prepared; a result that cannot be prepared is not kept.
     */
    async function keep(key, raw, how, version, order) {
        let kept = false;
        try {
            const value = await how.prepare(raw, undefined);
            if (mayKeep(key, order)) {
                kept = remember(key, value, how, version, order);
            }
        } catch {
            // the next call loads again and says why
        } finally {
            emit({ type: "settled", key, kept, late: true });
        }
    }

    /** Keeps a value with when its load ended (ttl and stale's since count from then) and its version; whether it did. */
    function remember(key, value, how, version, order) {
        if (version === null && !how.ttl && !(how.maxStale > 0)) {
            return false;
        }
        const bytes = how.sizeOf(value);
        const share = Math.floor(cache.limit() * OWNER_SHARE);
        if (bytes > share) {
            // not kept: every call loads again; said once an hour per source, so the operator can size the cache
            if (Date.now() - (tooLargeAt.get(how.source) ?? -Infinity) >= TOO_LARGE_EVERY) {
                tooLargeAt.set(how.source, Date.now());
                how.log.warn(`the source ${how.label}: its data (${mib(bytes)} MiB) is larger than a quarter of sourceCache.maxMb (${mib(share)} MiB), so it is not kept and every call loads it again; raise sourceCache.maxMb to keep it`, { source: how.label });
            }
            return false;
        }
        cache.set(key, { value, version, loadedAt: Date.now(), order }, { identity: how.owner, bytes });
        return true;
    }

    /**
     * A failed load: last good data after a transient failure (and the warning that says so), else
     * the caller's error; a failure that is not transient drops what was kept for the key.
     */
    function failed(key, error, how) {
        const answer = new LoadFailure(error);
        const transient = isTransient(error);
        if (!transient) {
            if (key !== null) {
                refuse(key);
            }
            if (error instanceof SourceError || isOwnError(error)) {
                how.log.debug(`the source ${how.label} refused: ${kindOf(error)}`, { source: how.label });
            } else {
                // the source's own message only with --log debug (log.error)
                how.log.error(error, { source: how.label });
            }
            throw answer;
        }
        const kept = key !== null && how.maxStale > 0 ? cache.get(key) : undefined;
        if (kept && Date.now() - kept.loadedAt <= how.maxStale * 1000) {
            how.log.warn(`the source ${how.label} could not be loaded (${kindOf(error)}); its last good data from ${isoOf(kept.loadedAt)} stands in`, { source: how.label, ...waitFields(error) });
            return { value: kept.value, stale: { since: isoOf(kept.loadedAt) } };
        }
        how.log.warn(`the source ${how.label} could not be loaded (${kindOf(error)})`, { source: how.label, ...waitFields(error) });
        throw answer;
    }

    return {
        runLoad,
        size: () => cache.size(),
        running: (source) => running.get(source)?.total ?? 0,
        /** The bytes the load cache may hold (sourceCache.maxMb); one owner's share is OWNER_SHARE of them. */
        cacheBytes: () => cache.limit(),
        claimCacheBytes,
        /** @param {(event: LoadEvent) => void} listener */
        [LOAD_HOOKS]: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        }
    };

    /**
     * A context's size for the load cache (sourceCache.maxMb): the cache takes the largest of the
     * contexts open, or LOAD_CACHE's without any. Returns the release for the context's close, which
     * sizes it again (trimming to the largest still open, never below it).
     * @param {number} bytes
     * @returns {() => void}
     */
    function claimCacheBytes(bytes) {
        const claim = { bytes };
        claims.add(claim);
        resize();
        return () => {
            claims.delete(claim);
            resize();
        };
    }

    /** Sizes the load cache to the largest claim. */
    function resize() {
        cache.resize(Math.max(0, ...[...claims].map((c) => c.bytes)) || LOAD_CACHE.bytes);
    }
}

/**
 * Whether kept data may be reused: with a version, while it is the same (and within `ttl` when set);
 * without one, within `ttl`.
 */
function freshOf(kept, version, ttl) {
    const young = typeof ttl === "number" && ttl > 0 && Date.now() - kept.loadedAt < ttl * 1000;
    return version !== null ? kept.version === version && (typeof ttl !== "number" || young) : young;
}

/** The server's one loader (one per process: the cache's bounds hold for all sources together). */
export const loadRunner = createLoadRunner();
