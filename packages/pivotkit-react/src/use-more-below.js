import { useEffect, useState } from "react";

/**
 * A callback ref for a scrolling part of a menu: marks it with `data-pk-more` while more of it lies
 * below its edge, so a fade at its bottom says the list goes on (styles.css); a low window cuts a
 * long menu, and a person would not know it scrolls. Checked on scroll and when it or its content
 * changes size.
 * @returns {(node: HTMLElement | null) => void}
 */
export function useMoreBelow() {
    const [node, setNode] = useState(/** @type {HTMLElement | null} */ (null));
    useEffect(() => {
        if (!node) {
            return undefined;
        }
        const check = () => node.toggleAttribute("data-pk-more", node.scrollTop + node.clientHeight < node.scrollHeight - 1);
        check();
        node.addEventListener("scroll", check, { passive: true });
        const ro = typeof ResizeObserver === "function" ? new ResizeObserver(check) : null;
        ro?.observe(node);
        for (const child of node.children) {
            ro?.observe(child);
        }
        return () => {
            node.removeEventListener("scroll", check);
            ro?.disconnect();
        };
    }, [node]);
    return setNode;
}
