/* Failures of a code or HTTP source: what a caller may read, what the log says and when last good data may stand in. */

import { CodedError } from "pivotkit-core/internal";
import { networkFailureOf } from "pivotkit-node/net";
import { cleanText } from "pivotkit-core/import";
import { OperationError } from "pivotkit-report/operations";
import { errorDetails } from "../request-id.js";

/** The codes a source may answer with a SourceError. */
export const SOURCE_ERROR_CODES = Object.freeze(["NOT_ALLOWED", "INVALID_INPUT", "DATA_NOT_AVAILABLE", "SOURCE_UNAVAILABLE"]);

/** Why a source is unavailable, when it is not "right now": each picks a fixed text (rest/problem.js serverTextOf). */
export const SOURCE_REASONS = Object.freeze(["refused", "setup"]);

/** A backend's HTTP statuses that mean "try again later". */
export const TRANSIENT_STATUSES = Object.freeze([429, 502, 503, 504]);

/** The most characters of a SourceError's publicMessage a caller gets. */
export const PUBLIC_MESSAGE_MAX = 300;

/** What a caller is told for each code when the source gives no publicMessage. */
const DEFAULT_TEXT = Object.freeze({
    NOT_ALLOWED: "you may not see this source's data",
    INVALID_INPUT: "the source did not accept these parameters",
    DATA_NOT_AVAILABLE: "the source has no data you may see for these parameters",
    SOURCE_UNAVAILABLE: "the source is not available right now"
});

/**
 * An error a source's code throws to say what went wrong in words a caller may read:
 *
 *   throw new SourceError("NOT_ALLOWED", { publicMessage: "You may not see this team's tickets." });
 *   throw new SourceError("SOURCE_UNAVAILABLE", { transient: true });   // last good data may stand in
 *
 * `code` is one of SOURCE_ERROR_CODES; `publicMessage` is the only text of the source that reaches a
 * caller (for the codes below 500; SOURCE_UNAVAILABLE always says a fixed text of pivotkit's). For
 * SOURCE_UNAVAILABLE only: `transient: true` allows last good data, `status` (a backend's HTTP status,
 * also for the log) of 429, 502, 503 or 504 makes it transient when `transient` is not given,
 * `retryAfter` (seconds) is passed on as Retry-After, and `reason` picks which of pivotkit's fixed
 * texts the caller reads (SOURCE_REASONS: "refused", the backend refused this server's access;
 * "setup", the source is not set up correctly; none: not available right now). A refusal (the other
 * codes) is never transient.
 * @extends {CodedError<"NOT_ALLOWED" | "INVALID_INPUT" | "DATA_NOT_AVAILABLE" | "SOURCE_UNAVAILABLE", undefined>}
 */
export class SourceError extends CodedError {
    /**
     * @param {"NOT_ALLOWED" | "INVALID_INPUT" | "DATA_NOT_AVAILABLE" | "SOURCE_UNAVAILABLE"} code
     * @param {{ transient?: boolean, publicMessage?: string, status?: number, retryAfter?: number, reason?: "refused" | "setup" }} [how]
     */
    constructor(code, how = {}) {
        if (!SOURCE_ERROR_CODES.includes(code)) {
            throw new TypeError(`SourceError: the code is one of ${SOURCE_ERROR_CODES.join(", ")}`);
        }
        const status = Number.isInteger(how.status) ? /** @type {number} */ (how.status) : undefined;
        super(code, `${code}${status !== undefined ? ` (status ${status})` : ""}`);
        this.name = "SourceError";
        /** @type {boolean} */
        this.transient = code === "SOURCE_UNAVAILABLE" && (typeof how.transient === "boolean" ? how.transient : status !== undefined && TRANSIENT_STATUSES.includes(status));
        /** @type {string | undefined} */
        this.publicMessage = typeof how.publicMessage === "string" ? how.publicMessage : undefined;
        /** @type {number | undefined} */
        this.status = status;
        /** @type {number | undefined} seconds, as OperationError's details take them */
        this.retryAfter = Number.isSafeInteger(how.retryAfter) && /** @type {number} */ (how.retryAfter) >= 0 ? how.retryAfter : undefined;
        /** @type {"refused" | "setup" | undefined} */
        this.reason = code === "SOURCE_UNAVAILABLE" && SOURCE_REASONS.includes(/** @type {any} */ (how.reason)) ? how.reason : undefined;
    }
}

/** Marks the error of the load runner's time limit. */
const TIMED_OUT = Symbol("pivotkit.timedOut");

/** Marks the error of a caller's own wait (runLoad's `wait`): the setting that ended it. */
const WAIT_SETTING = Symbol("pivotkit.waitSetting");

/** Marks an error pivotkit made itself while it prepared loaded data (a run limit), which passes as it is. */
const OWN = Symbol("pivotkit.ownError");

/**
 * Marks an OperationError as pivotkit's own (a `prepare` step's run limit), so runLoad passes it on
 * as it is; any other error of `prepare` (a host's getter that throws while its rows are read) is the
 * source's failure.
 * @template {Error} E
 * @param {E} error
 * @returns {E}
 */
export const ownError = (error) => Object.defineProperty(error, OWN, { value: true });

/** Whether an error is one ownError marked. */
export const isOwnError = (error) => Boolean(read(error, OWN));

/** Reads a property of something a source threw; a getter that throws reads as nothing. */
const read = (value, key) => {
    try {
        return value !== null && typeof value === "object" ? value[key] : undefined;
    } catch {
        return undefined;
    }
};

/**
 * A load or a caller hit its time limit. Only the caller's own wait names its setting.
 * @param {string} message
 * @param {string} [setting]
 */
export function timeLimitError(message, setting) {
    return Object.assign(new Error(message), { [TIMED_OUT]: true, ...(setting !== undefined ? { [WAIT_SETTING]: setting } : {}) });
}

/** Whether the load runner made this error for a time limit. */
export const isTimeLimit = (error) => Boolean(read(error, TIMED_OUT));

/** A caller may try again when no slot is free or a shared load was cancelled. @param {number} [retryAfter] */
export const unavailable = (retryAfter) => new OperationError("SOURCE_UNAVAILABLE", DEFAULT_TEXT.SOURCE_UNAVAILABLE, errorDetails({ retryable: true, retryAfter }));

/** Whether an error, its causes or an AggregateError's errors carry a network code that may pass (pivotkit-node/net's `passes`). */
function hasNetworkCode(error, depth = 0) {
    if (depth > 4 || error === null || typeof error !== "object") {
        return false;
    }
    const code = read(error, "code");
    if (networkFailureOf(code).passes === true) {
        return true;
    }
    const errors = read(error, "errors");
    return hasNetworkCode(read(error, "cause"), depth + 1) || (Array.isArray(errors) && errors.slice(0, 8).some((e) => hasNetworkCode(e, depth + 1)));
}

/**
 * Whether a failed load may pass by itself, so last good data may stand in: the load runner's time limit,
 * a network error, or a SourceError that says so. Anything else (a plain Error, a refusal) is not.
 * @param {unknown} error
 */
export function isTransient(error) {
    if (error instanceof SourceError) {
        return error.code === "SOURCE_UNAVAILABLE" && error.transient === true;
    }
    return isTimeLimit(error) || hasNetworkCode(error);
}

/**
 * What a caller gets for a source's failure: a SourceError's code with its publicMessage (cleaned,
 * capped) or the code's own words; pivotkit's own error (ownError: a limit of the source's settings)
 * as it is; anything else (whatever it is, an OperationError of the source's own too)
 * SOURCE_UNAVAILABLE, retryable when the failure is transient, with the SourceError's `reason` (which
 * fixed text the caller reads). The source's error is the cause, for the log.
 * @param {unknown} error
 * @returns {OperationError}
 */
export function sourceFailure(error) {
    if (isOwnError(error)) {
        // pivotkit's own (a limit of the source's settings): as it is
        return /** @type {OperationError} */ (error);
    }
    const transient = isTransient(error);
    if (error instanceof SourceError && SOURCE_ERROR_CODES.includes(error.code) && error.code !== "SOURCE_UNAVAILABLE") {
        // cut without leaving half of a character outside the Basic Multilingual Plane
        const text = typeof error.publicMessage === "string" ? cleanText(error.publicMessage).trim().slice(0, PUBLIC_MESSAGE_MAX).replace(/[\uD800-\uDBFF]$/, "") : "";
        return Object.assign(new OperationError(error.code, text || DEFAULT_TEXT[error.code], errorDetails({ retryable: false })), { cause: error });
    }
    const retryAfter = error instanceof SourceError && transient ? error.retryAfter : undefined;
    const reason = error instanceof SourceError ? error.reason : undefined;
    return Object.assign(new OperationError("SOURCE_UNAVAILABLE", DEFAULT_TEXT.SOURCE_UNAVAILABLE, errorDetails({ retryable: transient, ...(retryAfter !== undefined ? { retryAfter } : {}) })), { cause: error, ...(reason ? { reason } : {}) });
}

/** How a log line names a failure, never with the source's words. */
export const kindOf = (error) => (read(error, WAIT_SETTING) ? `time limit ${read(error, WAIT_SETTING)}` : isTimeLimit(error) ? "time limit" : error instanceof SourceError ? `SourceError ${error.code}${error.status !== undefined ? ` (status ${error.status})` : ""}` : hasNetworkCode(error) ? "network error" : String(read(error, "name") ?? "error").slice(0, 60));

/** A log line's fields for a caller's own wait that ended: the cause and the setting. */
export const waitFields = (error) => (read(error, WAIT_SETTING) ? { cause: "timeout", setting: read(error, WAIT_SETTING) } : {});
