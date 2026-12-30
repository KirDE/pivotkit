/*
 * What a screen reader hears during a drag. Like dnd-collision.js, this loads with dnd-run.js.
 * The chips' shifts on each render stay in dnd-shifts.js.
 */

import { fill } from "./labels.js";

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
