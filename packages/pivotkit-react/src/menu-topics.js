/*
 * The topics of the menus in levels (level-menu.jsx) as data. Each menu (a field's, a value's,
 * Table settings, Chart settings in chart-topics.js, More) has one table for its first level,
 * its levels of choices or forms and its search. A chip menu's `change()` returns the next view
 * and the history's note, so the menus, search and tests run the same code. A toolbar menu's
 * `run()` calls the report. Arrow keys, type-ahead and row names also live here.
 * Loaded with the menus (menus.js).
 */

import { CATALOG, COLOR_SCALES, aggregatorsFor, fieldLabel, formatter, isFormat } from "pivotkit-core";
import { fill, plural } from "./labels.js";
import { dateRangeText, dateDisplayLocale } from "./date-context.js";
import { calendarDays, groupHint, groupStats } from "./group-context.js";
import { columnText, groupingName, refLabel, relativeText, sortGlyph, sortText, valueLabels } from "./names.js";
import { ZONES, dateSpan, filterZoneFields, filtersOf, groupField, groupingOf, isFiltered, moveField, numericResult, ownOrderOf, reorder, sameRef, setSort, shownSort, sortEntry, sortOf, sourceOf } from "./view-ops.js";
import { foldChoices, rowFoldTexts } from "./menu-fold.js";
import { TOTALS, filterState, keepsBlanks, measureChoices, quickChoice, ruleKind, setQuickRange, setRule, setTopFilter, totalNoEffect, updateValue, withMeasure } from "./menu-ops.js";

export { chartTopics } from "./chart-topics.js";
export { rowFoldTexts };

/** @typedef {import("./chart-topics.js").Entry} Entry */

/**
 * One choice of a topic: a menu item. `change` gives the next view and the history's note, or `run`
 * does what it does; `closes`: the menu closes after it (the chip it belongs to is replaced, or moves
 * away). `checkbox`: a switch (`checked` on or off) instead of one of several; `disabled` with the
 * `reason`; `info`: the id of its explanation (labels.settingInfo). `open`: the id of a topic whose
 * level it opens (after `run`; Back puts the focus on `backTo`, else on the choice), instead of applying; `dialog`: it
 * opens a dialog of its own (the help); `actions`: an entry's own actions next to it
 * (choices themselves, drawn as icon buttons with `label`); `color`: a colour field beside it, a menu
 * item that opens the browser's colour picker (`pick` gets #rrggbb), its dot in `shown` where the chart draws
 * another colour than `value`; `current`: the entry shown now. A switch
 * (`checkbox`) keeps its level open after it, so people flip several in a row.
 * @typedef {{ id: string, text: string, change?: () => { view: any, note: any } | null, run?: () => void, checked?: boolean,
 *   hint?: string, icon?: string, closes?: boolean, checkbox?: boolean, disabled?: boolean, reason?: string, info?: string,
 *   keywords?: string, open?: string, dialog?: boolean, backTo?: string, actions?: Array<Choice & { label: string }>, current?: boolean, testId?: string, label?: string,
 *   color?: { id: string, value: string, shown?: string, label: string, pick: (color: string) => void },
 *   tags?: Array<{ icon: string, text: string }>, className?: string, note?: string, noteInName?: boolean, scale?: string[] }} Choice
 * `tags`: small marks after the text (the zones a field is in), hidden from assistive technology;
 * `scale`: the colours of a colour scale, low to high, drawn as a strip after the text;
 * `note`: a line under the text that says what choosing it does, read with it (`noteInName`: as part of
 * its name, where it tells entries of the same text apart: a saved view's sheet); `className`: the
 * item's own class (a field's type).
 */

/**
 * One topic of a menu. `kind`: "segmented" its choices on the first level side by side, "inline" one
 * below the other (`titled`: under its title), "menu" a row that opens a level with its choices,
 * "panel" a row that opens a level with a form (the menu's component draws it, by the topic's id),
 * "nested" a row that opens another menu in levels: the menu's `panel()` for it must render a
 * LevelMenu, which draws the level's head (level-menu.jsx).
 * `state` is what is set, in short, on the row's right; `changed` marks a setting that is not the
 * default; `spoken`: the row's whole name for a screen reader, where ", changed" would not say what
 * the mark means; `rule`: a rule above its row; `info` the id of an explanation next to the level's title. `hidden`: a level a choice
 * opens, with no row of its own (`levelTitle` its title); `note`: a line under its choices.
 * @typedef {{ id: string, title: string, kind: "segmented" | "inline" | "menu" | "panel" | "nested", testId?: string,
 *   groups?: Array<{ title?: string, choices: Choice[] }>, state?: string | null, changed?: boolean, spoken?: string, rule?: boolean,
 *   icon?: string, titled?: boolean, info?: string, hidden?: boolean, levelTitle?: string, note?: string | null, noteId?: string, intro?: string,
 *   keywords?: string, searchExtra?: Array<{ id: string, text: string, focus?: string, choice?: Choice, keywords?: string }>,
 *   searchFor?: (query: string) => Array<{ id: string, text: string, focus?: string, choice: Choice, keywords?: string }> }} Topic
 * `keywords`: more words the search finds the topic's entries by (a choice's own `keywords` put it
 * first among the hits for them); `searchExtra`: more entries of a panel topic (a part of its level,
 * or a quick choice of it); `searchFor`: entries made from what is typed ("last 3 years", "from 2022").
 */

/** The formats the value menu offers first, and those under "More formats"; any other format of a view still works. */
export const FORMAT_CHOICES = Object.freeze(["number", "number:0", "number:2", "currency", "percent"].filter(isFormat));
export const MORE_FORMATS = Object.freeze(["compact", "bytes", "duration:h", "duration:s"].filter(isFormat));
/** A format of a view that writes a number as an offered one does, checked as that one: "integer" is "number:0". */
const SAME_FORMAT = Object.freeze({ integer: "number:0" });

/**
 * The offered format a view's format is (SAME_FORMAT; a currency that writes the example as the
 * offered Currency does is that one: pivotkit-core's own currency named by its code), else the
 * format itself.
 * @param {string | null | undefined} format
 * @param {(f: string) => string} example  a format's example in the report's locale
 */
function offeredAs(format, example) {
    if (!format) {
        return format;
    }
    if (Object.hasOwn(SAME_FORMAT, format)) {
        return SAME_FORMAT[format];
    }
    return /^currency:/i.test(format) && example(format) === example("currency") ? "currency" : format;
}

/** The calculations offered first; the others are under "More calculations". */
const COMMON_SHOW_AS = CATALOG.showAs.filter((s) => ["percentOfGrandTotal", "percentOfRowTotal", "percentOfColumnTotal"].includes(s));
/**
 * The number a format's example shows, by the kind of number the format is for. Compact's is in the
 * millions: German and Japanese do not shorten thousands, so 1234.5 would show as a plain number
 * (#773). Its label names no example: the hint shows the one of the report's locale.
 */
const EXAMPLE = Object.freeze({ percent: 0.25, compact: 1234567, bytes: 1536000, "duration:h": 1.5, "duration:s": 3725 });

/** The quick choices of Top items, besides Off and a count of one's own. */
export const TOP_COUNTS = Object.freeze([3, 5, 10]);

/**
 * Move to another zone, and left or right in its own: each closes the menu (the chip moves).
 * @returns {Topic}
 */
function moveTopic(view, zone, index, count, labels, name, type, defaults) {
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
        searchExtra: TOP_COUNTS.map((n) => ({
            id: `top-${n}`,
            text: fill(labels.topBadge, { count: n.toLocaleString(locale) }),
            choice: { id: `top-${n}`, text: fill(labels.topBadge, { count: n.toLocaleString(locale) }), checked: Boolean(top && !top.bottom && top.count === n), change: () => ({ view: setTopFilter(view, field, { count: n, bottom: false, by: topBy }, top), note: { step: "top", field: name } }) }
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
export function filterTopic({ view, field, labels, locale, state, encoded }) {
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
                  return { id: `quick-${unit}-${n}`, text, choice: { id: `quick-${unit}-${n}`, text, change: () => ({ view: setQuickRange(view, field, { unit, count: n, anchor, blanks }, previous), note }) } };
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
                  return { id: `compare-${op}-${n}`, text, choice: { id: `compare-${op}-${n}`, text, change: () => ({ view: setRule(view, field, null, entry), note }) } };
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

/**
 * A format in words: its own label, a number with other decimals ("Number, 1 decimal"), a currency
 * with its code ("Currency (USD)"), else the label of its kind, else its name.
 * @param {string} format
 */
export function formatLabel(format, labels, locale) {
    if (Object.hasOwn(labels.formats, format)) {
        return labels.formats[format];
    }
    const decimals = /^number:(\d+)$/.exec(format);
    if (decimals) {
        return plural(labels.formatDecimals, Number(decimals[1]), { lang: labels.lang, locale });
    }
    const [kind, code] = format.split(":");
    if (kind === "currency" && code && Object.hasOwn(labels.formats, kind)) {
        // the code tells it from the offered Currency (pivotkit-core's own, the euro)
        return `${labels.formats.currency} (${code.toUpperCase()})`;
    }
    return Object.hasOwn(labels.formats, kind) ? labels.formats[kind] : format;
}

/** The theme's colour scale as a strip: its low, middle and high tokens (styles.css; table.jsx SCALE_MID). */
const THEME_SCALE = Object.freeze(["var(--pk-scale-low)", "var(--pk-scale-mid, color-mix(in srgb, var(--pk-scale-low), var(--pk-scale-high)))", "var(--pk-scale-high)"]);

/**
 * The colours of a value's colour scale (Highlight › Colour scale on): the theme's, then pivotkit-core's
 * COLOR_SCALES, each with its colours as a strip; a view's own colours (from a file or a link) stay
 * a choice of their own while they are set. A choice writes `conditional.colors`; the theme's writes none.
 * @param {string[]} colors  the value's own colours ([] for the theme's)
 * @param {(colors: string[]) => () => { view: any, note: any }} write
 * @returns {Topic}
 */
function scaleTopic(colors, write, labels) {
    const same = (list) => list.length === colors.length && list.every((c, i) => c.toLowerCase() === colors[i].toLowerCase());
    const presets = Object.entries(COLOR_SCALES).map(([key, list]) => ({ key, list: [...list] }));
    const own = colors.length > 0 && !presets.some((p) => same(p.list));
    /** @type {Choice[]} */
    const choices = [
        { id: "scale-theme", text: labels.scaleNames.theme, scale: [...THEME_SCALE], checked: colors.length === 0, change: colors.length === 0 ? () => null : write([]) },
        ...presets.map(({ key, list }) => ({ id: `scale-${key}`, text: labels.scaleNames[key], note: key === "redGreen" ? labels.scaleRedGreenHint : undefined, scale: list, checked: same(list), change: same(list) ? () => null : write(list) })),
        ...(own ? [{ id: "scale-own", text: labels.scaleOwn, scale: colors, checked: true, change: () => null }] : [])
    ];
    const current = choices.find((c) => c.checked);
    return { id: "scaleColors", title: labels.scaleColors, kind: "menu", icon: "heatmap", state: current?.text, changed: colors.length > 0, keywords: labels.scaleKeywords, groups: [{ choices }] };
}

/**
 * The topics of a value's menu: Summarize by, Show as, Number format (each a level), Highlight (side
 * by side), Name, Move to. A value whose result is no number has no Show as, format or highlight.
 * @param {{ view: any, index: number, types: Map<string, string>, labels: any, locale: string, defaultsOf?: (field: string) => any,
 *   earlier?: () => any[] }} input  `earlier`: the history's views before this one, oldest first
 * @returns {Topic[]}
 */
export function valueTopics({ view, index, types, labels, locale, defaultsOf, earlier }) {
    const spec = view.values[index];
    const type = spec.field ? types.get(spec.field.toLowerCase()) ?? "string" : "number";
    const defaults = spec.field ? defaultsOf?.(spec.field) : undefined;
    const name = valueLabels(view.values, labels)[index];
    const set = (patch) => () => ({ view: updateValue(view, index, patch, { defaults }), note: { step: "value", field: name } });
    const aggs = spec.field ? aggregatorsFor(type) : ["count"];
    // another aggregator is another chip (its key): the menu closes
    const agg = (a) => ({ id: `agg-${a}`, text: labels.core.aggregators[a] ?? a, checked: spec.agg === a, closes: true, change: set({ agg: a }) });
    const rare = aggs.filter((a) => !CATALOG.commonAggregators.includes(a));
    /** @type {Topic[]} */
    const topics = [
        {
            id: "summarize",
            title: labels.aggregation,
            kind: "menu",
            icon: "sigma",
            state: labels.core.aggregators[spec.agg] ?? spec.agg,
            groups: [{ choices: CATALOG.commonAggregators.filter((a) => aggs.includes(a)).map(agg) }, ...(rare.length ? [{ title: labels.moreStatistics, choices: rare.map(agg) }] : [])]
        }
    ];
    if (numericResult(spec, type)) {
        // the shares in percent are found as "percent" too, before the number format of that name
        const showAs = (s) => {
            const text = labels.showAsNames[s] ?? s;
            return { id: `showas-${s}`, text, keywords: text.includes("%") ? labels.showAsKeywords : undefined, checked: spec.showAs?.type === s, change: set({ showAs: { type: s, axis: spec.showAs?.axis ?? "rows" } }) };
        };
        const along = spec.showAs && CATALOG.showAsAlongAxis.includes(spec.showAs.type) ? spec.showAs : null;
        topics.push({
            id: "showAs",
            title: labels.showAs,
            kind: "menu",
            info: "showAs",
            icon: "table",
            state: spec.showAs ? labels.showAsNames[spec.showAs.type] ?? spec.showAs.type : labels.showAsNone,
            changed: Boolean(spec.showAs),
            groups: [
                { choices: [{ id: "showas-none", text: labels.showAsNone, checked: !spec.showAs, change: set({ showAs: null }) }, ...COMMON_SHOW_AS.map(showAs)] },
                { title: labels.moreCalculations, choices: CATALOG.showAs.filter((s) => !COMMON_SHOW_AS.includes(s)).map(showAs) },
                ...(along ? [{ title: labels.along, choices: ["rows", "cols"].map((axis) => ({ id: `along-${axis}`, text: labels.zones[axis], checked: along.axis === axis, change: set({ showAs: { ...along, axis } }) })) }] : [])
            ]
        });
        const example = (f) => formatter(f, { locale })(Object.hasOwn(EXAMPLE, f) ? EXAMPLE[f] : 1234.5);
        // Percent reads the value as a share (0.25 is 25%): its example shows both
        const hint = (f) => (f === "percent" ? `${formatter("number", { locale })(EXAMPLE.percent)} → ${example(f)}` : example(f));
        const own = offeredAs(spec.format, example);
        const format = (f) => ({ id: `format-${f}`, text: labels.formats[f] ?? f, hint: hint(f), keywords: labels.formatKeywords[f], checked: own === f, change: set({ format: f }) });
        const formatName = own ? formatLabel(own, labels, locale) : labels.formatAuto;
        // a format of the view that is not offered (number:1 from a host's defaults): checked, first
        const offered = !own || FORMAT_CHOICES.includes(own) || MORE_FORMATS.includes(own);
        topics.push({
            id: "format",
            title: labels.format,
            kind: "menu",
            icon: "number",
            state: formatName,
            changed: Boolean(spec.format) && spec.format !== defaults?.format,
            groups: [
                {
                    choices: [
                        ...(offered ? [] : [{ id: "format-current", text: formatName, hint: example(spec.format), checked: true, change: set({ format: spec.format }) }]),
                        { id: "format-auto", text: labels.formatAuto, checked: !spec.format, change: set({ format: null }) },
                        ...FORMAT_CHOICES.map(format)
                    ]
                },
                { title: labels.moreFormats, choices: MORE_FORMATS.map(format) }
            ]
        });
        /**
         * A highlight of the value: its own of that type when it had one (the view's colours; also an
         * earlier step's, so None and back keeps them), else the theme's colours (pivotkit-core's
         * DEFAULT_THEME gives them).
         */
        const ownOf = (type) => {
            const same = (v) => v.agg === spec.agg && (v.field ?? null) === (spec.field ?? null);
            for (const v of [view, ...[...(earlier?.() ?? [])].reverse()]) {
                const c = (v.values ?? []).find(same)?.conditional;
                if (c?.type === type) {
                    return c;
                }
            }
            return type === "colorScale" ? { type } : { type, color: null };
        };
        const highlight = (id, text, type) => {
            const checked = (spec.conditional?.type ?? null) === type;
            return { id, text, checked, change: checked ? () => null : set({ conditional: type ? ownOf(type) : null }) };
        };
        // three choices: side by side on the first level
        topics.push({
            id: "highlight",
            title: labels.conditional,
            kind: "segmented",
            icon: "sparkle",
            changed: Boolean(spec.conditional),
            groups: [
                {
                    // the one checked changes nothing; another brings back the value's own colours of that kind
                    choices: [
                        highlight("cond-none", labels.conditionalNone, null),
                        highlight("cond-colorScale", labels.colorScale, "colorScale"),
                        highlight("cond-dataBar", labels.dataBar, "dataBar")
                    ]
                }
            ]
        });
    }
    if (spec.conditional?.type === "colorScale") {
        topics.push(scaleTopic(spec.conditional.colors ?? [], (colors) => set({ conditional: { type: "colorScale", colors } }), labels));
    }
    topics.push({ id: "name", title: labels.rename, kind: "panel", icon: "text", state: name, changed: Boolean(spec.label), keywords: labels.nameKeywords });
    topics.push(moveTopic(view, "values", index, view.values.length, labels, name, type));
    return topics;
}

/**
 * The Table settings menu: the totals as switches (off, with the reason, where the table has no such
 * total), then Rows with Expand all and Collapse all; Collapse all says what it keeps in the chart's
 * words ("Show Region only"). A switch applies at once and the menu stays open; Expand all and
 * Collapse all close it.
 * @param {{ view: any, labels: any, folding: { canExpand: boolean, canCollapse: boolean, why: any },
 *   act: { total: (key: string, on: boolean) => void, expand: () => void, collapse: () => void } }} input
 * @returns {Topic[]}
 */
export function tableTopics({ view, labels, folding, act }) {
    const words = rowFoldTexts(view, labels);
    return [
        {
            id: "totals",
            title: labels.totals,
            kind: "inline",
            titled: true,
            groups: [
                {
                    choices: TOTALS.map((key) => {
                        const why = totalNoEffect(view, key);
                        // a switch that changes nothing shows no tick: the table has no such total
                        return { id: `total-${key}`, text: labels[key], checkbox: true, checked: why === null && view.totals[key], disabled: why !== null, reason: why ? labels[why] : undefined, info: key, run: () => act.total(key, !view.totals[key]) };
                    })
                }
            ]
        },
        {
            id: "rows",
            title: labels.zones.rows,
            kind: "inline",
            titled: true,
            groups: [{ choices: foldChoices(folding, labels, act, { expand: labels.expandAll, collapse: labels.collapseAll, hint: words.named ? words.collapse : undefined }, ["expand-all", "collapse-all"]) }]
        }
    ];
}

/**
 * The topics of "More". With the report's help (`help`): first the group "Tips and help", its entries
 * right there - "How do I…?" (opens the help, whose last row holds the keyboard shortcuts), the help
 * button's switch (where the button can be in the toolbar: `help.inToolbar` is not null; either way
 * it closes More, where the note on More shows the first time the button goes) and the tips' switches (where the host leaves them to the user). Without it: Help first, a level with the
 * tips' switches and a row that opens the keyboard shortcuts (a panel, toolbar-panels.jsx). The
 * toolbar's buttons that moved into More follow below, after a rule (`moved`, movedTopics).
 * @param {{ labels: any, tips: { controls: boolean, on: boolean, canReset: boolean }, explanations: { on: boolean } | null,
 *   help?: { inToolbar: boolean | null } | null, moved?: MovedButton[],
 *   act: { tipsOn: (on: boolean) => void, resetTips: () => void, explain: (on: boolean) => void, openHelp?: () => void, helpInToolbar?: (on: boolean) => void } }} input
 * @returns {Topic[]}
 */
export function moreTopics({ labels, tips, explanations, help = null, moved = [], act }) {
    return [...helpTopics({ labels, tips, explanations, help, act }), ...movedTopics(moved, labels)];
}

/**
 * A toolbar button that moved into More, as the toolbar defines it once (toolbar.jsx: `actions`):
 * its menu is the button's own, shown in a level of More. `kind` "menu": its `choices`; "panel" or
 * "nested": `panel` draws it (a form; a LevelMenu). `state` and `changedWord` (what the mark means)
 * are functions of the menus' texts, which the toolbar does not load; `words`: the state is words,
 * not a name, so the row's name reads it lower-case after the title; `rule`: a rule above its row
 * (the first of its group).
 * @typedef {{ id: string, title: string, icon: string, testId: string, kind: "menu" | "panel" | "nested", choices?: Choice[], rule?: boolean,
 *   panel?: (close: () => void) => any, state?: (labels: any) => string | null, words?: boolean, changed?: boolean, changedWord?: (labels: any) => string }} MovedButton
 */

/**
 * The rows of the buttons that moved into More, each like every row that opens a level: its icon,
 * name, state with the mark and "›". Its name for a screen reader is one sentence ("Start over, at
 * the start view"; "Views, Mine, unsaved changes").
 * @param {MovedButton[]} moved
 * @param {any} labels
 * @returns {Topic[]}
 */
function movedTopics(moved, labels) {
    const lower = (/** @type {string} */ text) => text.charAt(0).toLocaleLowerCase(labels.lang) + text.slice(1);
    return moved.map(({ choices, state, words, changedWord, ...m }) => {
        const shown = state?.(labels) ?? null;
        const mark = m.changed && changedWord ? `, ${lower(changedWord(labels))}` : "";
        return /** @type {Topic} */ ({ ...m, rule: Boolean(m.rule), changed: Boolean(m.changed), state: shown, groups: choices ? [{ choices }] : undefined, spoken: rowName(m.title, shown && words ? lower(shown) : shown, Boolean(mark), mark) });
    });
}

/**
 * The help's topics of More (moreTopics).
 * @param {any} input  as moreTopics
 * @returns {Topic[]}
 */
function helpTopics({ labels, tips, explanations, help, act }) {
    /** @type {Choice[]} */
    const switches = [];
    if (tips.controls) {
        switches.push({ id: "show-tips", text: labels.showTips, checkbox: true, checked: tips.on, run: () => act.tipsOn(!tips.on) });
    }
    if (explanations) {
        switches.push({ id: "show-explanations", text: labels.showSettingInfo, checkbox: true, checked: explanations.on, run: () => act.explain(!explanations.on) });
    }
    if (tips.controls) {
        switches.push({ id: "reset-tips", text: labels.resetTips, icon: "reset", disabled: !tips.canReset, run: act.resetTips });
    }
    if (help) {
        /** @type {Choice[]} */
        const own = [{ id: "open-help", testId: "more-help", text: labels.helpButton, icon: "help", closes: true, dialog: true, run: act.openHelp }];
        if (help.inToolbar !== null) {
            // switched off, More closes: the note on More says where the help went (help-extras.jsx)
            own.push({ id: "help-in-toolbar", text: labels.helpInToolbar, checkbox: true, checked: help.inToolbar, closes: true, run: () => act.helpInToolbar?.(!help.inToolbar) });
        }
        return [{ id: "tipsHelp", title: labels.tipsAndHelp, kind: "inline", titled: true, groups: [{ choices: [...own, ...switches] }] }];
    }
    switches.push({ id: "shortcuts", text: labels.shortcutsTitle, icon: "info", open: "shortcuts" });
    return [
        { id: "help", title: labels.helpAndShortcuts, levelTitle: labels.help, kind: "menu", icon: "info", testId: "more-help", groups: [{ choices: switches }] },
        { id: "shortcuts", title: labels.shortcutsTitle, kind: "panel", hidden: true, levelTitle: `${labels.help} › ${labels.shortcutsTitle}` }
    ];
}

/**
 * The ids of the Views menu's entries: by their group, their name and how often the name came
 * before in that group, so an entry keeps its id when one before it is deleted, and two entries of
 * one name are told apart.
 * @param {Array<{ scope: string, name: string }>} templates
 */
export function entryIds(templates) {
    const seen = new Map();
    return templates.map((t) => {
        const key = `${t.scope}:${t.name}`;
        seen.set(key, (seen.get(key) ?? 0) + 1);
        return `entry:${key}:${seen.get(key)}`;
    });
}

/**
 * The entry the focus goes to once the entry at `place` of a group is deleted: the next one, else
 * the one before it; undefined when it was the only one.
 * @template T
 * @param {T[]} list
 * @param {number} place
 */
export const afterDelete = (list, place) => list[place + 1] ?? list[place - 1];

/**
 * One entry of a menu's search: a choice of a topic (with the path to it), or a topic's level
 * (`focus`: the part of it to show and focus).
 * @typedef {{ id: string, text: string, path: string, topic: Topic, choice?: Choice, focus?: string, keywords?: string }} SearchEntry
 */

/**
 * Every entry of a menu, for its search: each choice with the titles above it as its path ("Number
 * format › More formats"), each panel as an entry that opens it, and the entries a topic makes from
 * what is typed (`query`).
 * @param {Topic[]} topics
 * @param {string} [query]
 * @returns {SearchEntry[]}
 */
export function searchEntries(topics, query = "") {
    return topics.flatMap((topic) => {
        if (topic.hidden) {
            return [];
        }
        const typed = query && topic.searchFor ? topic.searchFor(query) : [];
        const extra = [...typed, ...(topic.searchExtra ?? [])].map((x) => ({ id: x.id, text: x.text, path: topic.title, topic, choice: x.choice, focus: x.focus, keywords: x.keywords }));
        return topic.kind === "panel"
            ? [{ id: `open-${topic.id}`, text: topic.title, path: "", topic }, ...extra]
            : (topic.groups ?? []).flatMap((g) => g.choices.map((choice) => ({ id: choice.id, text: choice.text, path: [topic.title, g.title].filter(Boolean).join(" › "), topic, choice })));
    });
}

/** At most this many hits show. */
export const SEARCH_HITS = 8;

/**
 * The entries every word of `query` is found in (its text or its path), at most SEARCH_HITS; those
 * whose text starts with the query first. `more`: how many more entries match than `hits` holds.
 * @param {SearchEntry[]} entries
 * @param {string} query
 * @param {string} [locale]
 * @returns {{ hits: SearchEntry[], more: number }}
 */
export function searchHits(entries, query, locale) {
    const lower = (s) => s.toLocaleLowerCase(locale);
    const words = lower(query).split(/\s+/).filter(Boolean);
    if (!words.length) {
        return { hits: [], more: 0 };
    }
    const found = entries.filter((e) => {
        const text = lower(`${e.text} ${e.path} ${e.topic.keywords ?? ""} ${e.choice?.keywords ?? e.keywords ?? ""}`);
        return words.every((w) => text.includes(w));
    });
    // a stable sort: the entries with the first word among their own keywords ("percent": the shares
    // of Show as), then those whose text starts with it, in their order, then the rest
    const own = (/** @type {SearchEntry} */ e) => lower(e.choice?.keywords ?? "").split(/\s+/).includes(words[0]);
    const rank = (/** @type {SearchEntry} */ e) => (own(e) ? 0 : lower(e.text).startsWith(words[0]) ? 1 : 2);
    const ranked = [0, 1, 2].flatMap((r) => found.filter((e) => rank(e) === r));
    return { hits: ranked.slice(0, SEARCH_HITS), more: Math.max(0, ranked.length - SEARCH_HITS) };
}

/**
 * A row's accessible name: "Filter, 3 of 12, changed" (`changedWord`: ", changed").
 * @param {string} title
 * @param {string | null | undefined} state
 * @param {boolean | undefined} changed
 * @param {string} changedWord
 */
export const rowName = (title, state, changed, changedWord) => `${title}${state ? `, ${state}` : ""}${changed ? changedWord : ""}`;

/**
 * Where the focus goes in a list of `count` items from `at` for a key (ArrowDown, ArrowUp, Home,
 * End), around the ends; null for another key.
 * @param {string} key
 * @param {number} at  -1 when no item has the focus
 * @param {number} count
 */
export function stepIndex(key, at, count) {
    if (count === 0) {
        return null;
    }
    switch (key) {
        case "ArrowDown":
            return (at + 1) % count;
        case "ArrowUp":
            return at <= 0 ? count - 1 : at - 1;
        case "Home":
            return 0;
        case "End":
            return count - 1;
        default:
            return null;
    }
}

/**
 * Type-ahead: the next item after `at` whose text starts with `typed` (the letters typed in a short
 * while), around the end; null when none does.
 * @param {string[]} texts
 * @param {number} at
 * @param {string} typed
 * @param {string} [locale]
 */
export function typeAheadIndex(texts, at, typed, locale) {
    const want = typed.toLocaleLowerCase(locale);
    // the same letter again moves on; more letters stay on the item while it still matches
    const from = typed.length > 1 ? at : at + 1;
    for (let i = 0; i < texts.length; i++) {
        const k = (Math.max(0, from) + i) % texts.length;
        if (texts[k].trim().toLocaleLowerCase(locale).startsWith(want)) {
            return k;
        }
    }
    return null;
}
