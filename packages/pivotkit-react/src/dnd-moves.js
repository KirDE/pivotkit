/*
 * The pure parts of drag and drop, tested without a DOM: how the chips of a zone make room and what a
 * screen reader hears ("Region is over Rows, position 2 of 3"). dnd.jsx and dnd-run.js wire them to
 * @dnd-kit. What only a running drag asks is in dnd-collision.js.
 */

import { fill } from "./labels.js";

/**
 * Where the chips of a zone stand while one of them is dragged over another of the same zone: each
 * takes the place of the position it will have after the drop, so the zone makes room where the chip
 * goes (a sortable list). The dragged chip's own place moves there too.
 * @param {ReadonlyArray<{ id: string, left: number, top: number }>} places  the zone's chips in order,
 *   where each stood when the drag started
 * @param {number} from  the dragged chip's index
 * @param {number | null} to  the index of the chip it is over; null over none of the zone's chips
 * @returns {Map<string, { x: number, y: number }>}  the shift of each chip that moves
 */
export function shiftsOf(places, from, to) {
    const shifts = new Map();
    if (to === null || to === from || !places[from] || !places[to]) {
        return shifts;
    }
    const order = places.map((_, i) => i);
    order.splice(to, 0, ...order.splice(from, 1));
    order.forEach((was, now) => {
        if (was !== now) {
            shifts.set(places[was].id, { x: places[now].left - places[was].left, y: places[now].top - places[was].top });
        }
    });
    return shifts;
}

/**
 * What a screen reader hears while dragging: the zone and the position ("Rows, position 2 of 3").
 * Each takes the dragged item's data (DragSource) and the data of the target it is over, or null.
 * A chip dropped on the field list ends in silence: the report's note of the removal says it, with
 * its Undo, once (use-steps.js).
 * @param {import("./labels.js").UiLabels} labels
 */
export function announcementsOf(labels) {
    const nameOf = (source) => source?.label ?? source?.field ?? "";
    const where = (source, over, at, end, panel) => {
        const field = nameOf(source);
        if (!over) {
            return null;
        }
        if (over.kind === "panel") {
            // a field of the list is not over a zone yet; a chip over the list is about to leave
            return source?.kind === "field" ? null : fill(panel, { field });
        }
        const zone = labels.zones[over.zone] ?? over.zone;
        if (over.kind === "chip") {
            const same = source?.kind === "chip" && source.zone === over.zone;
            const count = (over.count ?? over.index + 1) + (same ? 0 : 1);
            return fill(at, { field, zone, position: over.index + 1, count });
        }
        return fill(end, { field, zone });
    };
    return {
        start: (source) => fill(labels.dragStart, { field: nameOf(source) }),
        over: (source, over) => where(source, over, labels.dragOverAt, labels.dragOverEnd, labels.dragRemove) ?? fill(labels.dragOverNone, { field: nameOf(source) }),
        end: (source, over) => where(source, over, labels.dragEndAt, labels.dragEndEnd, "") ?? fill(labels.dragCancel, { field: nameOf(source) }),
        cancel: (source) => fill(labels.dragCancel, { field: nameOf(source) })
    };
}
