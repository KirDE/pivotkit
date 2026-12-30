// Sort entries and the field's own order, including defaults supplied by the host.
import { clone, same, sourceOf } from "./view-fields.js";

/**
 * Sort of a field: { by: "label" | "value" | "custom", order, value?, items? }; null removes the field's sort entry
 * (natural label order).
 */
export function setSort(view, field, sort) {
    const next = clone(view);
    next.sort = next.sort.filter((s) => !same(s.field, field));
    if (sort) {
        next.sort.push({ field, ...sort });
    }
    return next;
}

/**
 * The view with the host's custom order (fieldDefaults.order) for every field on Rows or Columns that
 * has no sort entry: a saved or default view sorts such a field as placing it in the UI does
 * (addField). A custom sort without items means the field's own order (#1410): it gets the host's
 * items and keeps its direction. A field with another entry keeps it, "A to Z" included; a grouping
 * has items of its own.
 * Returns the same view when there is nothing to add.
 * @param {any} view  normalized
 * @param {(field: string) => unknown[] | undefined} orderOf  the host's order of a source field
 */
export function withHostOrders(view, orderOf) {
    const missing = [...view.rows, ...view.cols].filter((field) => {
        const s = sortOf(view, field);
        return !view.derived.some((d) => same(d.name, field)) && (!s || (s.by === "custom" && !s.items));
    });
    const added = missing.map((field) => ({ field, order: orderOf(field) })).filter(({ order }) => isHostOrder(order));
    return added.reduce((v, { field, order }) => setSort(v, field, { by: "custom", order: sortOf(v, field)?.order ?? "asc", items: [.../** @type {unknown[]} */ (order)] }), view);
}

/** The sort entry of a field, or null. */
export function sortOf(view, field) {
    return view.sort.find((s) => same(s.field, field)) ?? null;
}

/** @typedef {"host" | "calendar" | null} OwnOrder  the order a field has of its own (ownOrderOf) */

/**
 * True when the host gives an order (fieldDefaults.order): a list with at least one item.
 * @param {unknown} order
 * @returns {order is unknown[]}
 */
export const isHostOrder = (order) => Array.isArray(order) && order.length > 0;

/**
 * The order a field has of its own, or null: "host" for the host's (fieldDefaults.order), "calendar"
 * for month or day names (pivotkit-core's Column.order, #1297), which pivotkit-core applies while the
 * field has no sort entry. A grouping has items of its own, and a grouping's name may equal a column's.
 * A caller without the host's settings leaves `hostOrder` out: withHostOrders stores the host's order
 * as the field's sort entry, and an entry wins over either.
 * @param {any} view @param {string} field
 * @param {import("pivotkit-core").Encoded | undefined} encoded
 * @param {unknown[]} [hostOrder]  the host's order of the field (fieldDefaults.order)
 * @returns {OwnOrder}
 */
export function ownOrderOf(view, field, encoded, hostOrder) {
    if (sourceOf(view, field) !== field) {
        return null;
    }
    if (isHostOrder(hostOrder)) {
        return "host";
    }
    return encoded?.column(field)?.order ? "calendar" : null;
}

/**
 * The sort a field's own order stands for while it has no entry: a custom order, marked `calendar`
 * for month or day names, so its words say "Calendar order"; null without an order of its own (A to Z).
 * @param {OwnOrder | undefined} own
 */
export const ownSort = (own) => (own ? { by: "custom", order: "asc", ...(own === "calendar" ? { calendar: true } : {}) } : null);

/**
 * The sort a field is shown in: its entry, else its own order (ownSort), else null (A to Z). A custom
 * entry without items is the field's own order in the entry's direction (#1410), or its labels' order
 * while the data gives the field none.
 * @param {any} view @param {string} field
 * @param {OwnOrder} [own]  the field's own order (ownOrderOf)
 */
export function shownSort(view, field, own) {
    const s = sortOf(view, field);
    if (s?.by === "custom" && !s.items) {
        return { by: "label", ...ownSort(own), field, order: s.order };
    }
    return s ?? (own ? { field, ...ownSort(own) } : null);
}

/**
 * The entry setSort writes for a sort the user chose: A to Z is the default without an entry, except
 * for a field with an order of its own, which keeps it as an entry, or that order would come back
 * (withHostOrders).
 * @param {{ by: string, order: string }} spec
 * @param {OwnOrder} [own]  the field's own order (ownOrderOf)
 */
export function sortEntry(spec, own) {
    return spec.by === "label" && spec.order === "asc" && !own ? null : spec;
}
