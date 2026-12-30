import { useEffect, useRef, useState } from "react";

/**
 * Runs the last function handed to `later` a moment after the last call (the typing stopped); `now`
 * runs it at once, `cancel` drops it.
 * @param {number} [wait]  ms
 */
export function useLater(wait = 450) {
    const timer = useRef(/** @type {ReturnType<typeof setTimeout> | null} */ (null));
    const job = useRef(/** @type {(() => void) | null} */ (null));
    const cancel = () => {
        if (timer.current) {
            clearTimeout(timer.current);
        }
        timer.current = null;
        job.current = null;
    };
    const now = () => {
        const run = job.current;
        cancel();
        run?.();
    };
    // the menu closing (a click outside it, Tab) or the level going applies what waits, as leaving
    // the field does; Escape in the field takes it back first (cancel)
    const latest = useRef(now);
    useEffect(() => {
        latest.current = now;
    });
    useEffect(() => () => latest.current(), []);
    return {
        later: (/** @type {() => void} */ fn) => {
            cancel();
            job.current = fn;
            timer.current = setTimeout(now, wait);
        },
        now,
        cancel
    };
}

/**
 * A value the user types that applies a moment after the typing stops (`apply` with the text), at
 * once on Enter or when the field is left; Escape gives the text it had back. Returns the text and
 * what the field's handlers call.
 * @param {string} applied  the text that applies now
 * @param {(text: string) => void} apply
 * @param {number} [wait]  ms; 0: only on Enter and when the field is left (a name)
 */
export function useAppliedText(applied, apply, wait = 450) {
    const [text, setText] = useState(applied);
    // the text that applies; one changed elsewhere (Undo) shows here while nothing is typed
    const [seen, setSeen] = useState(applied);
    if (applied !== seen) {
        setSeen(applied);
        if (text === seen) {
            setText(applied);
        }
    }
    // what the handlers and the timer read: the latest text, the text that applies, apply
    const live = useRef({ text, seen, apply });
    useEffect(() => {
        live.current = { ...live.current, seen, apply };
    });
    const later = useLater(wait);
    const flush = () => {
        later.cancel();
        if (live.current.text !== live.current.seen) {
            live.current.seen = live.current.text;
            live.current.apply(live.current.text);
        }
    };
    // a name waits for Enter or the field's blur; the menu closing first (a click outside) applies it too
    const flushLatest = useRef(flush);
    useEffect(() => {
        flushLatest.current = flush;
    });
    useEffect(() => () => flushLatest.current(), []);
    return {
        text,
        set: (/** @type {string} */ value) => {
            live.current.text = value;
            setText(value);
            if (wait > 0) {
                later.later(flush);
            }
        },
        flush,
        /** Escape: back to the text that applies; true when there was something to give back. */
        restore: () => {
            later.cancel();
            if (live.current.text === live.current.seen) {
                return false;
            }
            live.current.text = live.current.seen;
            setText(live.current.seen);
            return true;
        }
    };
}
