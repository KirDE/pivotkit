// Listen to the reader during one step of Show me (help-guide.jsx).
import { stepElement } from "./help-show.js";
import { useIsoLayoutEffect } from "./iso.js";

/**
 * What the reader does at a step: a click on its control (or Enter on a control that is no button)
 * takes the step, at the last step ends the guide (not where the reader picks several, `keep`); a click
 * elsewhere, outside the card, and Escape end it. A single step ends at the next press or key. The
 * control is looked up at the press, from the step's first render on: a reader who acts at once (Enter
 * on the entry the menu just focused) is not missed. While the step's control is not there yet (its
 * menu opens again), a click elsewhere does not end it.
 * @param {HTMLElement | null} root
 * @param {HTMLElement | null} layer
 * @param {import("./use-help.js").Guide} guide
 * @param {import("react").RefObject<HTMLElement | null>} card
 * @param {{ current: { end: () => void, next: () => void } }} act
 */
export function useReader(root, layer, guide, card, act) {
    useIsoLayoutEffect(() => {
        const doc = root?.ownerDocument;
        if (!root || !doc) {
            return undefined;
        }
        const step = guide.steps[guide.at];
        // an own question's ring on the page: its card alone, which the reader's next press or key ends
        const single = Boolean(step.target);
        const last = guide.at === guide.steps.length - 1;
        const control = () => stepElement(root, layer, step, true);
        const onKey = (/** @type {KeyboardEvent} */ e) => {
            const el = control();
            const take = e.key === "Enter" || e.key === " ";
            if (e.key === "Escape" || (single && take)) {
                act.current.end();
            } else if (take && el && e.composedPath().includes(el)) {
                if (step.apply && e.key === "Enter" && el.matches("input[type=radio]")) {
                    // Space already clicks a radio. Let Enter take the same step.
                    e.preventDefault();
                    el.click();
                } else if (!el.matches("button, input, select, textarea, a") && !(step.keep && last) && !step.gone) {
                    // a control that acts on its keys, not on a click (a number of the table)
                    act.current.next();
                }
            }
        };
        const onDown = () => act.current.end();
        const onClick = (/** @type {MouseEvent} */ e) => {
            const el = control();
            if ((card.current && e.composedPath().includes(card.current)) || !el) {
                return;
            }
            // End after a radio's click. A render in capture can restore its old checked state
            // before React reads the change, even for a count the reader chose instead.
            if (step.apply) {
                setTimeout(act.current.end);
            } else if (!e.composedPath().includes(el)) {
                act.current.end();
            } else if (!(step.keep && last) && !step.gone) {
                act.current.next();
            }
        };
        doc.addEventListener("keydown", onKey, true);
        doc.addEventListener(single ? "pointerdown" : "click", single ? onDown : onClick, true);
        return () => {
            doc.removeEventListener("keydown", onKey, true);
            doc.removeEventListener(single ? "pointerdown" : "click", single ? onDown : onClick, true);
        };
    }, [root, layer, guide, card, act]);
}
