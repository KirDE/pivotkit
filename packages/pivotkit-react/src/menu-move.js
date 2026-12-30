// The Move choices shared by field and value menus.
import { fill } from "./labels.js";
import { ZONES, moveField, reorder } from "./view-ops.js";

/** @typedef {import("./menu-topics.js").Topic} Topic */
/** @typedef {import("./menu-topics.js").Choice} Choice */

/**
 * Move to another zone, and left or right in its own: each closes the menu (the chip moves).
 * @returns {Topic}
 */
export function moveTopic(view, zone, index, count, labels, name, type, defaults) {
    const note = (z) => ({ step: "moved", field: name, zone: z });
    // into Values: a new value, counted or summed by the field's settings (an identifier is counted)
    /** @type {Choice[]} */
    const choices = ZONES.filter((z) => z !== zone).map((z) => ({ id: `move-${z}`, text: fill(labels.moveTo, { zone: labels.zones[z] }), icon: "chevronRight", closes: true, change: () => ({ view: moveField(view, zone, index, z, undefined, { type, defaults: z === "values" ? defaults : undefined }), note: note(z) }) }));
    if (zone !== "filters" && index > 0) {
        choices.push({ id: "move-left", text: labels.moveLeft, icon: "chevronRight", closes: true, change: () => ({ view: reorder(view, zone, index, index - 1), note: { step: "reordered", zone } }) });
    }
    if (zone !== "filters" && index < count - 1) {
        choices.push({ id: "move-right", text: labels.moveRight, icon: "chevronRight", closes: true, change: () => ({ view: reorder(view, zone, index, index + 1), note: { step: "reordered", zone } }) });
    }
    return { id: "move", title: labels.moveToTitle, kind: "menu", icon: "swap", groups: [{ choices }] };
}
