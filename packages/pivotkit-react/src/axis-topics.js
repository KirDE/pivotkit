// Menu topics for fields on Rows, Columns and Filters.
import { CATALOG, fieldLabel } from "pivotkit-core";
import { fill, plural } from "./labels.js";
import { dateRangeText, dateDisplayLocale } from "./date-context.js";
import { calendarDays, groupHint, groupStats } from "./group-context.js";
import { columnText, groupingName, refLabel, relativeText, sortGlyph, sortText } from "./names.js";
import { dateSpan, filterZoneFields, filtersOf, groupField, groupingOf, isFiltered, ownOrderOf, sameRef, setSort, shownSort, sortEntry, sortOf, sourceOf } from "./view-ops.js";
import { filterState, keepsBlanks, measureChoices, quickChoice, ruleKind, setQuickRange, setRule, setTopFilter, withMeasure } from "./menu-ops.js";
import { moveTopic } from "./menu-move.js";

/** @typedef {import("./menu-topics.js").Topic} Topic */
/** @typedef {import("./menu-topics.js").Choice} Choice */

/** The quick choices of Top items, besides Off and a count of one's own. */
export const TOP_COUNTS = Object.freeze([3, 5, 10]);

/**
 * Default order: back to the order of a new view from any sort, by a column too (#917), as Reset
 * filter does for the filter. That order has no sort entry (A to Z, oldest first, or the calendar
 * order of month or day names), or it is the host's order, which comes back without one
 * (withHostOrders). Greyed out while the field sorts so.
 * `name`: the field's name in the note; `sort`: the field's sort entry, if any; `own`: the field's own
 * order (ownOrderOf); `hostOrder`: the host's order (fieldDefaults.order) when `own` is "host".
 * @param {{ view: any, field: string, name: string, sort: any, own: import("./view-ops.js").OwnOrder, hostOrder?: any[], labels: any }} options
 * @returns {Topic}
 */
function defaultOrderTopic({ view, field, name, sort, own, hostOrder = [], labels }) {
    // a custom order's items may have taken the field's type: compared entry by entry, as text
    const isHostOrder = () => sort.by === "custom" && sort.order === "asc" && sort.items?.length === hostOrder.length && sort.items.every((x, i) => String(x) === String(hostOrder[i]));
    const isDefault = !sort || (own === "host" ? isHostOrder() : own !== "calendar" && sort.by === "label" && sort.order === "asc");
    const choice = { id: "sort-default", text: labels.sortDefault, icon: "reset", keywords: labels.sortDefaultKeywords, disabled: isDefault, reason: isDefault ? labels.sortIsDefault : undefined, change: () => ({ view: setSort(view, field, null), note: { step: "sortDefault", field: name } }) };
    return { id: "sortDefault", title: labels.sortOrder, kind: "inline", groups: [{ choices: [choice] }] };
}

/**
 * The orders a field's menu offers: its own order (`own`, ownOrderOf), the host's order when that is
 * it (`hostOrder`, fieldDefaults.order), and the items of "Custom order" (`customItems`: the view's
 * custom order, else the host's). Month or day names without either are "calendar": pivotkit-core
 * sorts them in calendar order while the field has no entry, so that order is "Calendar order" with no
 * entry, its reverse a custom sort without items (#1410), and A to Z an entry. A grouped field has
 * items of its own.
 * @param {any} view @param {string} field @param {any} sort the field's sort entry, if any
 * @param {((field: string) => any) | undefined} defaultsOf @param {any} encoded
 */
function ordersOf(view, field, sort, defaultsOf, encoded) {
    const own = ownOrderOf(view, field, encoded, defaultsOf?.(field)?.order);
    const hostOrder = own === "host" ? defaultsOf?.(field)?.order : undefined;
    const customItems = sort?.items ?? hostOrder ?? null;
    return { own, hostOrder, customItems };
}

/**
 * The sort topics of a field's menu on Rows or Columns: sort by label (side by side), sort by a value
 * or in a custom order, Default order.
 * @returns {Topic[]}
 */
function sortTopics({ view, field, name, date, types, labels, locale, defaultsOf, encoded, limits }) {
    const stored = sortOf(view, field);
    // the values a sort can go by (one the view no longer shows stays a choice while it sorts)
    const measures = withMeasure(measureChoices(view, (f) => types.get(f.toLowerCase())), stored?.by === "value" ? stored.value : null);
    const { own, hostOrder, customItems } = ordersOf(view, field, stored, defaultsOf, encoded);
    const calendar = own === "calendar";
    const sort = stored && shownSort(view, field, own);
    // the menu's choices sort by the whole row: none is checked while one column decides (#70)
    const isSort = (by, order, ref) => (sort ? sort.by === by && sort.order === order && (by !== "value" || (sameRef(sort.value, ref) && !sort.column)) : by === (calendar ? "custom" : "label") && order === "asc");
    /** @returns {Choice} */
    const sortChoice = (id, text, by, order, ref, icon) => ({
        id: `sort-${id}`,
        text,
        icon,
        checked: isSort(by, order, ref),
        change: () => {
            // the calendar order is the field's default, without an entry; its reverse stores no items,
            // so a month the data gets later falls into place
            const toCalendar = by === "custom" && order === "asc" && !customItems;
            const spec = toCalendar ? null : by === "value" ? { by, order, value: ref } : by === "custom" && customItems ? { by, order, items: [...customItems] } : { by, order };
            return { view: setSort(view, field, spec && sortEntry(spec, own)), note: { step: "sort", field: name } };
        }
    });
    const byValue = measures.flatMap((m, i) => {
        const value = refLabel(view, m, labels);
        // every sort choice and topic: the glyph of the chip and the table's header for its order (#1087)
        return [
            sortChoice(`value-desc-${i}`, fill(labels.sortValueDesc, { value }), "value", "desc", m, sortGlyph({ by: "value", order: "desc" })),
            sortChoice(`value-asc-${i}`, fill(labels.sortValueAsc, { value }), "value", "asc", m, sortGlyph({ by: "value", order: "asc" }))
        ];
    });
    // one value with its two choices stays inline; the calendar order (a field's default, as A to Z
    // is) does not push the value's choices a level deeper, a custom order does
    const inline = byValue.length + (customItems ? 2 : 0) <= 2;
    if (customItems || calendar) {
        const [asc, desc] = customItems ? [labels.sortCustom, labels.sortCustomDesc] : [labels.sortCalendar, labels.sortCalendarDesc];
        byValue.push(sortChoice("custom", asc, "custom", "asc", null, sortGlyph({ by: "custom", order: "asc" })), sortChoice("custom-desc", desc, "custom", "desc", null, sortGlyph({ by: "custom", order: "desc" })));
    }
    const shown = shownSort(view, field, calendar ? own : null);
    const otherSort = shown && shown.by !== "label" ? sortText(view, shown, labels, shown.column && encoded ? columnText(view, shown.column, encoded, labels, locale, limits) : undefined) : null;
    return [
        {
            id: "sort",
            title: labels.sort,
            kind: "segmented",
            icon: sortGlyph({ by: "label", order: "asc" }),
            // a sort by a value (or a custom order) is said here too: the segments then show none
            state: otherSort,
            changed: Boolean(otherSort),
            groups: [{ choices: [sortChoice("label-asc", date ? labels.sortOldestShort : labels.sortLabelAsc, "label", "asc", null), sortChoice("label-desc", date ? labels.sortNewestShort : labels.sortLabelDesc, "label", "desc", null)] }]
        },
        // one value: largest and smallest first right here; more: a level of their own
        { id: "sortValue", title: labels.sortByValue, kind: inline ? "inline" : "menu", icon: sortGlyph({ by: "value", order: "desc" }), state: otherSort, changed: Boolean(otherSort), groups: [{ choices: byValue }] },
        defaultOrderTopic({ view, field, name, sort, own, hostOrder, labels })
    ];
}

/** A choice found by search carries its own id and text into the results. @param {Choice} choice */
const searchChoice = (choice) => ({ id: choice.id, text: choice.text, choice });

/**
 * The topics of a field's menu on Rows or Columns: sort by label (side by side), sort by a value,
 * Default order, Filter, the grouping of a date or a number, Top items, Name, Move to.
 * @param {{ view: any, zone: string, index: number, field: string, types: Map<string, string>,
 *   labels: any, locale: string, state?: any, defaultsOf?: (field: string) => any, encoded?: any, limits?: Partial<import("pivotkit-core").Limits> }} input
 *   `state`: the chip's state (zones.jsx), for the filter's "3 of 12"; `limits`: the host's (LimitsContext); `encoded`: the data, for the
 *   search's quick choices of a date field
 * @returns {Topic[]}
 */
export function axisTopics({ view, zone, index, field, types, labels, locale, state, defaultsOf, encoded, limits }) {
    const source = sourceOf(view, field);
    const name = fieldLabel(field, labels.core);
    const sourceType = types.get(source.toLowerCase());
    const date = sourceType === "date";
    const grouping = groupingOf(view, field);
    const number = (x) => x.toLocaleString(locale, { maximumFractionDigits: 6 });
    /** @type {Topic[]} */
    const topics = [
        ...sortTopics({ view, field, name, date, types, labels, locale, defaultsOf, encoded, limits }),
        filterTopic({ view, field, labels, locale, state, encoded })
    ];
    if (date) {
        topics.push(groupTopic({ view, field, source, labels, locale, encoded }));
    } else if (sourceType === "number") {
        const bins = grouping?.by === "bin" ? grouping : null;
        topics.push({ id: "bins", title: labels.bins, kind: "panel", icon: "number", state: bins ? fill(labels.binsState, { size: number(bins.size), start: number(bins.origin ?? 0) }) : labels.off, changed: Boolean(bins) });
    }
    const top = filtersOf(view, field, ["top"])[0];
    const topBy = top?.by ?? measureChoices(view, (f) => types.get(f.toLowerCase()))[0];
    topics.push({
        id: "top",
        title: labels.topN,
        kind: "panel",
        icon: "top",
        state: top ? topText(view, top, labels, locale) : labels.off,
        changed: Boolean(top),
        // Top 3, Top 5, Top 10 are found ("top 5", "5") and apply at once from the search
        searchExtra: TOP_COUNTS.map((n) => searchChoice({
            id: `top-${n}`,
            text: fill(labels.topBadge, { count: n.toLocaleString(locale) }),
            checked: Boolean(top && !top.bottom && top.count === n),
            change: () => ({ view: setTopFilter(view, field, { count: n, bottom: false, by: topBy }, top), note: { step: "top", field: name } })
        }))
    });
    topics.push(nameTopic(view, field, labels));
    topics.push(moveTopic(view, zone, index, view[zone].length, labels, name, sourceType, defaultsOf?.(field)));
    return topics;
}

/**
 * Name: the field's own name in the report (#158), a level with a text field (chip-menus.jsx
 * FieldNameLevel). Its state is the name the report shows.
 * @returns {Topic}
 */
function nameTopic(view, field, labels) {
    const own = Object.entries(view.fieldLabels ?? {}).some(([key]) => key.toLowerCase() === field.toLowerCase());
    return { id: "name", title: labels.rename, kind: "panel", icon: "text", state: fieldLabel(field, labels.core), changed: own, keywords: labels.nameKeywords };
}

/** The search's "a number" in what is typed: "last 3 years" 3, "from 2022" 2022. */
const NUMBER_TYPED = /\d+/;

/**
 * The Filter topic of a field's menu: its state in words ("last 5 years (2022–2026)", "3 of 12"), the
 * rules found by their names (they open the level on them), and from what is typed in the search,
 * for a date field: the quick choices with that count ("Last 3 years (2024–2026)") and, for a grouping
 * by year, a year compared ("From 2022"), applied at once.
 * @param {{ view: any, field: string, labels: any, locale: string, state?: any, encoded?: any }} input
 * @returns {Topic}
 */
function filterTopic({ view, field, labels, locale, state, encoded }) {
    const name = fieldLabel(field, labels.core);
    const note = { step: "filter", field: name };
    const filtered = filterState(view, field, state, labels, locale, encoded);
    const fk = encoded ? ruleKind(encoded, view, field) : null;
    const timeZone = encoded?.timeZone ?? "UTC";
    const capital = (text) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
    /** @type {Topic["searchFor"]} */
    const searchFor = fk?.quick
        ? (query) => {
              const n = Number(NUMBER_TYPED.exec(query)?.[0]);
              if (!Number.isSafeInteger(n) || n < 1) {
                  return [];
              }
              const units = n > CATALOG.relativeMaxCount ? [] : fk.months ? ["year", "month"] : ["year"];
              // the range takes the place of the quick choice, counts back from what the field's range does
              // now (the latest record, or today) and keeps the blanks as the field's rules do
              const anchor = filtersOf(view, field, ["relative"])[0]?.anchor;
              const previous = quickChoice(view, field, fk).filters[0] ?? null;
              const blanks = keepsBlanks(view, field) ? "include" : "exclude";
              // the same words as the chip and the Filter level: "Last 3 years (2024–2025; 2026 has no data)"
              const span = dateSpan(encoded, sourceOf(view, field));
              const ranges = units.map((unit) => {
                  const text = capital(relativeText({ unit, count: n, anchor }, labels, locale, timeZone, undefined, span));
                  return searchChoice({ id: `quick-${unit}-${n}`, text, change: () => ({ view: setQuickRange(view, field, { unit, count: n, anchor, blanks }, previous), note }) });
              });
              // a year of a grouping by year, written as its chip will say it ("from 2022"); a date
              // field compares days, which the rule editor picks
              const keyed = fk.item === "group" && n >= 1000 && n <= 9999 && view.derived.some((d) => d.name.toLowerCase() === field.toLowerCase() && d.by === "year");
              if (!keyed) {
                  return ranges;
              }
              const compares = [">=", "<=", "<", ">"].map((op) => {
                  const entry = { field, type: "compare", op, value: n, not: false, blanks: "exclude" };
                  // the words of the chip, with the year as typed ("from 2022", not a date)
                  const text = capital(fill(labels.compareShort[op], { value: String(n) }));
                  return searchChoice({ id: `compare-${op}-${n}`, text, change: () => ({ view: setRule(view, field, null, entry), note }) });
              });
              return [...compares, ...ranges];
          }
        : undefined;
    return {
        id: "filter",
        title: labels.filterTopic,
        kind: "panel",
        icon: "filter",
        state: filtered ?? labels.filterAll,
        changed: filtered !== null,
        keywords: labels.filterKeywords,
        // the rules are found by their names, and open the level on them
        searchExtra: [
            { id: "open-filter-rules", text: labels.rulesTitle, focus: "conditions" },
            // the rule on the name by its operators too ("does not begin with")
            // both add a rule: "rule" finds them under their "Filter by …" names
            { id: "open-filter-text", text: labels.addRuleName, focus: "conditions", keywords: `${labels.rulesTitle} ${Object.values(labels.labelOps).join(" ")}` },
            { id: "open-filter-value", text: labels.addRuleTotal, focus: "conditions", keywords: labels.rulesTitle }
        ],
        searchFor
    };
}

/**
 * The Group topic of a date: its units along the time line and over the years, each with what it
 * makes of the data (groupHint), and None. A unit replaces the field with its grouping, in Rows,
 * Columns or Filters, in the same place (another chip: the menu closes).
 * @param {{ view: any, field: string, source: string, labels: any, locale: string, encoded?: any }} input
 * @returns {Topic}
 */
function groupTopic({ view, field, source, labels, locale, encoded }) {
    const grouping = groupingOf(view, field);
    const stats = groupStats(encoded, source);
    const span = stats?.span;
    const dateLocale = dateDisplayLocale(view.formatting?.locale || locale);
    const regroup = (unit) => () => {
        const sourceName = fieldLabel(source, labels.core);
        const grouped = unit ? groupingName(sourceName, unit, labels) : null;
        return { view: groupField(view, field, unit, { name: grouped ?? undefined }).view, note: { step: "group", field: sourceName } };
    };
    const unit = (u) => ({ id: `group-${u}`, text: labels.units[u] ?? u, hint: groupHint(encoded, source, u, dateLocale, labels, stats), checked: grouping?.by === u, closes: true, change: regroup(u) });
    return {
        id: "group",
        // the data's range, and for a filtered field that another grouping clears the filter
        intro: [span ? fill(plural(labels.groupDataRange, calendarDays(span), { lang: labels.lang, locale: dateLocale }), { range: dateRangeText(span, dateLocale) }) : "", isFiltered(view, field) ? labels.groupClearsFilter : ""].filter(Boolean).join(" ") || undefined,
        title: labels.groupTopic,
        kind: "menu",
        icon: "date",
        state: grouping ? labels.units[grouping.by] ?? grouping.by : labels.groupNoneShort,
        changed: Boolean(grouping),
        groups: [
            { title: labels.groupTimeline, choices: CATALOG.timelineUnits.map(unit) },
            { title: labels.groupCyclic, choices: CATALOG.cyclicUnits.map(unit) },
            { choices: [{ id: "group-none", text: labels.groupNone, checked: !grouping, closes: true, change: regroup(null) }] }
        ]
    };
}

/**
 * The topics of a field's menu in Filters (the whole report): Filter, Group for a date, Move to.
 * @param {{ view: any, index: number, field: string, types: Map<string, string>, labels: any, locale: string, state?: any, encoded?: any }} input
 * @returns {Topic[]}
 */
export function filterZoneTopics({ view, index, field, types, labels, locale, state, encoded }) {
    const source = sourceOf(view, field);
    const type = types.get(source.toLowerCase());
    return [
        filterTopic({ view, field, labels, locale, state, encoded }),
        ...(type === "date" ? [groupTopic({ view, field, source, labels, locale, encoded })] : []),
        nameTopic(view, field, labels),
        moveTopic(view, "filters", index, filterZoneFields(view).length, labels, fieldLabel(field, labels.core), type)
    ];
}

/**
 * A Top items filter in words: "Top 10 by Sum of Revenue", "Bottom 3 by Count".
 * @param {any} view
 * @param {{ count: number, bottom?: boolean, by?: { field: string | null, agg: string } }} top
 */
export function topText(view, top, labels, locale) {
    const by = top.by ?? (view.values?.[0] ? { field: view.values[0].field ?? null, agg: view.values[0].agg } : null);
    return `${fill(top.bottom ? labels.bottomBadge : labels.topBadge, { count: top.count.toLocaleString(locale) })} ${fill(labels.by, { value: refLabel(view, by, labels) })}`;
}
