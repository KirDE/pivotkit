// The Rules section of the Filter level. Each row edits a rule or shows one from a loaded view.
// RuleEditor keeps an unfinished row in place while the view changes.
import React, { useContext, useEffect, useId, useRef, useState } from "react";
import { CATALOG, LIMITS, fieldLabel, numberItemText } from "pivotkit-core";
import { ClearInput } from "./clear-input.jsx";
import { useDateInput } from "./use-date-input.js";
import { useIsoLayoutEffect } from "./iso.js";
import { useFormName } from "./dom.js";
import { FILTER_LIST_MAX } from "./filter.jsx";
import { HelpContext } from "./help.js";
import { Icon } from "./icons.jsx";
import { fill, plural } from "./labels.js";
import { useAppliedText, useLater } from "./use-applied-text.js";
import { DateField, MeasurePick, NumberField, choiceIndex, fieldKeys, measuresOf, readNumber } from "./menu-fields.jsx";
import { isoDay, plainRange, refLabel } from "./names.js";
import { numberText, parseNumber } from "./numbers.js";
import { LayerContext, Popover } from "./popover.jsx";
import { filtersOf, hiddenNot, opOf, ruleOp } from "./view-ops.js";
import {
    RULE_OPS,
    ITEM_RULE_TYPES,
    RULES_MAX,
    RULE_TYPES,
    dateFromInput,
    relativeRule,
    searchItems,
    setRule,
    setRuleBlanks,
    storedNumberText,
    textRule
} from "./menu-ops.js";

export const twin = (op) => op === "between" || op === "notBetween";
/**
 * What a row's waiting value applies through: the row's latest `rule`, `apply` and `unset`, so a value
 * that applies later (a moment after the typing, or when its field is left after another rule was
 * added) goes into the row it is in now, a held one too (#245).
 * @template T
 * @param {T} props
 * @returns {React.MutableRefObject<T>}
 */
function useLatest(props) {
    const ref = useRef(props);
    useEffect(() => {
        ref.current = props;
    });
    return ref;
}

/**
 * A change that empties a value field (or leaves only spaces): its rule comes off, its row waits for a
 * new value. A comparison changed alone (to "is between") keeps the rule until its value is there.
 * @param {Record<string, unknown>} patch
 */
const emptied = (patch) =>
    ["a", "b", "count"].some((k) => {
        const v = patch[k];
        return typeof v === "string" && v.trim() === "";
    });
/** Rules as a text that does not depend on the order of their keys (normalize() writes its own order). */
const rulesKeyOf = (rules) => JSON.stringify(rules, (_k, v) => (v && typeof v === "object" && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort(([a], [b]) => (a < b ? -1 : 1))) : v));
/** The kind of row a rule is: the item itself (a comparison or a relative range), its total, its name. */
const rowKind = (f) => (!editable(f) ? "fixed" : f.type === "value" ? "total" : f.type === "text" ? "name" : "item");
/** The units of a rule's relative range ("is in the last [5] [years]"). */
const RANGE_UNITS = Object.freeze(["year", "month", "day"]);
/**
 * Whether a rule's row writes a relative range: one the chip says by its periods (names.js
 * `plainRange`), narrowed to what the row has fields for: the last N years, months or days, the
 * current one included.
 */
const ruleRange = (f) => plainRange(f) && (f.direction ?? "last") === "last" && f.includeCurrent !== false && RANGE_UNITS.includes(f.unit);
/**
 * The rows can remove but cannot edit a saved blank rule, a rule whose `not` they have no word
 * for, a relative range they do not write (next, this, before, rolling, hours, weeks or quarters
 * outside the quick choice) or a date comparison at another precision than the day.
 */
const editable = (f) => f.type !== "blank" && !hiddenNot(f) && (f.type !== "relative" || ruleRange(f)) && (f.type !== "compare" || (f.precision ?? "day") === "day");
/** A grouping's items above this many are picked from a searchable list, not a native select. */
const PICKER_MIN = 13;

/**
 * A grouping's item picked from a searchable list: a button with the current item opens a popover
 * with a search field and a listbox (the arrow keys move, Enter picks, Escape closes); the first
 * FILTER_LIST_MAX matches are listed. For lists too long for a native select.
 */
function ItemPicker({ items, truncated, value, onChange, label, testId, labels, locale }) {
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState("");
    const [active, setActive] = useState(0);
    const anchor = useRef(/** @type {HTMLButtonElement | null} */ (null));
    const listId = useId();
    const searchName = useFormName();
    const found = searchItems(items, query);
    const matching = found.slice(0, FILTER_LIST_MAX);
    const current = items.find((i) => String(i.value) === value);
    const show = () => {
        setQuery("");
        setActive(Math.max(0, items.findIndex((i) => String(i.value) === value)));
        setOpen(true);
    };
    const close = () => setOpen(false);
    const pick = (item) => {
        close();
        onChange(String(item.value));
    };
    const optionId = (i) => `${listId}-${i}`;
    const onKeyDown = (e) => {
        if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.min(matching.length - 1, Math.max(0, a + (e.key === "ArrowDown" ? 1 : -1))));
        } else if (e.key === "Enter") {
            e.preventDefault();
            if (matching[active]) {
                pick(matching[active]);
            }
        } else if (e.key === "Escape") {
            // closes the list alone (the level stays), the focus back on the button
            e.preventDefault();
            e.stopPropagation();
            close();
        }
    };
    return (
        <span className="pk-picker">
            <button
                ref={anchor}
                type="button"
                className="pk-picker-button"
                aria-haspopup="listbox"
                aria-expanded={open}
                aria-label={label}
                onClick={() => (open ? close() : show())}
                onKeyDown={(e) => {
                    if (!open && (e.key === "ArrowDown" || e.key === "ArrowUp")) {
                        e.preventDefault();
                        show();
                    }
                }}
                data-testid={testId}
            >
                {current ? current.label : value || labels.ruleValue}
            </button>
            <Popover open={open} anchor={anchor} onClose={close} label={label} className="pk-picker-pop">
                <input
                    type="search"
                    name={searchName}
                    role="combobox"
                    className="pk-picker-search"
                    value={query}
                    onChange={(e) => {
                        setQuery(e.target.value);
                        setActive(0);
                    }}
                    onKeyDown={onKeyDown}
                    aria-label={labels.pickerSearch}
                    aria-expanded="true"
                    aria-controls={listId}
                    aria-activedescendant={matching[active] ? optionId(active) : undefined}
                    aria-autocomplete="list"
                    autoComplete="off"
                    placeholder={labels.pickerSearch}
                    data-autofocus=""
                    data-testid="picker-search"
                />
                <ul role="listbox" id={listId} className="pk-picker-list" aria-label={label} data-testid="picker-list">
                    {matching.map((item, i) => (
                        <li
                            key={String(item.value)}
                            id={optionId(i)}
                            role="option"
                            aria-selected={String(item.value) === value}
                            className={`pk-picker-option${i === active ? " pk-picker-active" : ""}`}
                            onMouseMove={() => setActive(i)}
                            onClick={() => pick(item)}
                            data-testid="picker-option"
                        >
                            <span>{item.label}</span>
                            <span className="pk-count">{item.count.toLocaleString(locale)}</span>
                        </li>
                    ))}
                    {matching.length ? null : <li className="pk-hint pk-picker-none">{labels.pickerNone}</li>}
                </ul>
                <p className="pk-hint pk-picker-count" aria-live="polite" data-testid="picker-count">
                    {truncated ? labels.searchListed : fill(labels.pickerMatch, { count: found.length.toLocaleString(locale), total: items.length.toLocaleString(locale) })}
                </p>
            </Popover>
        </span>
    );
}

/** The already-computed field span selects text inputs for dates outside native date controls. */
export const expandedDateField = (kind, span) => kind === "date" && span !== null && [span.min, span.max].some((v) => /^(?:[+-]|0000-)/.test(isoDay(v)));

/** A saved comparison value as the rule field shows it; numbers follow the report locale. */
const itemRuleText = (value, kind, locale) => value === undefined ? "" : kind === "number" ? numberText(value, locale) : String(value);

/**
 * A rule on the item itself: "Released (Year) [is from] [2022]", "Price [is between] [10] and
 * [20]", for dates also "Released [is in the last] [5] [years]" (a relative range). The value is a
 * number typed, a day, or one of a grouping's items. Applies once it is complete; a value emptied
 * takes the rule off and leaves the row for a new value, as on the name.
 */
function ItemRule({ rule, ctx, apply, unset, first }) {
    const { field, labels, locale, fk, items } = ctx;
    const narrow = useContext(LayerContext).size === "narrow";
    const words = fk.dates ? labels.dateOps : labels.valueOps;
    const ops = fk.dates ? [...RULE_OPS.compare, "last"] : RULE_OPS.compare;
    const compared = rule?.type === "compare" ? rule : null;
    const ranged = rule?.type === "relative" ? rule : null;
    const expandedDates = useDateInput(compared, ctx.expandedDates);
    const [s, setS] = useState(() => ({
        op: ranged ? "last" : compared ? ruleOp(compared) : ">=",
        a: itemRuleText(compared?.value, fk.item, locale),
        b: itemRuleText(compared?.value2, fk.item, locale),
        count: numberText(ranged?.count ?? 5, locale),
        unit: ranged?.unit ?? "year"
    }));
    const later = useLater();
    const latest = useLatest({ rule, apply, unset });
    const formName = useFormName();
    const read = (text) => (fk.item === "number" ? parseNumber(text, locale) : fk.item === "date" ? dateFromInput(text, { signed: true }) : text === "" ? null : Number(text));
    const entryOf = (x) => {
        if (x.op === "last") {
            const n = readNumber(x.count, { kind: "count", max: CATALOG.relativeMaxCount, labels, locale }).value;
            // a loaded range's not and blanks stay as they are
            return n !== null ? { ...relativeRule(field, { unit: x.unit, count: n, anchor: ranged?.anchor }), ...(ranged ? { not: ranged.not, blanks: ranged.blanks } : {}) } : null;
        }
        const [a, b] = [read(x.a), read(x.b)];
        return a === null || (twin(x.op) && b === null) ? null : { field, type: "compare", ...opOf(x.op), value: a, ...(twin(x.op) ? { value2: b } : {}), blanks: compared?.blanks ?? "exclude" };
    };
    const change = (patch, wait = false) => {
        const next = { ...s, ...patch };
        setS(next);
        const run = () => {
            const entry = entryOf(next);
            if (entry) {
                latest.current.apply(entry);
            } else if (latest.current.rule && emptied(patch)) {
                // a value emptied takes the rule off, as on the name (#244)
                latest.current.unset();
            }
        };
        if (wait) {
            later.later(run);
        } else {
            later.cancel();
            run();
        }
    };
    const restore = () => {
        later.cancel();
        const was = { a: itemRuleText(compared?.value, fk.item, locale), b: itemRuleText(compared?.value2, fk.item, locale), count: numberText(ranged?.count ?? 5, locale) };
        if (s.a === was.a && s.b === was.b && s.count === was.count) {
            return false;
        }
        setS({ ...s, ...was });
        return true;
    };
    const keys = fieldKeys({ now: later.now, restore, back: ctx.back });
    const value = (key, label, testId) => {
        if (fk.item === "number") {
            const problem = readNumber(s[key], { required: false, labels, locale }).problem;
            return <NumberField value={s[key]} onChange={(t) => change({ [key]: t }, true)} onKeyDown={keys} onBlur={later.now} problem={problem} label={label} testId={testId} className="pk-field-label pk-narrow-input" />;
        }
        if (fk.item === "date") {
            return <DateField text={expandedDates} value={s[key]} onChange={(t) => change({ [key]: t })} onKeyDown={keys} label={label} testId={testId} labels={labels} />;
        }
        // a grouping: one of its items ("2022", "Mar 2025"), or the view's own when the data has it no more
        const listed = items.filter((i) => typeof i.value === "number");
        const own = s[key] !== "" && !listed.some((i) => String(i.value) === s[key]);
        if (listed.length >= PICKER_MIN && !narrow) {
            return <ItemPicker truncated={ctx.truncated} items={own ? [{ value: Number(s[key]), label: s[key], count: 0 }, ...listed] : listed} value={s[key]} onChange={(v) => change({ [key]: v })} label={label} testId={testId} labels={labels} locale={locale} />;
        }
        return (
            <select name={`${formName}-${key}`} value={s[key]} onChange={(e) => change({ [key]: e.target.value })} aria-label={label} data-testid={testId}>
                <option value="" disabled>
                    {labels.ruleValue}
                </option>
                {own ? <option value={s[key]}>{s[key]}</option> : null}
                {listed.map((i) => (
                    <option key={String(i.value)} value={String(i.value)}>
                        {i.label}
                    </option>
                ))}
            </select>
        );
    };
    const label = fk.item === "date" ? labels.ruleDate : labels.ruleValue;
    // "im letzten Monat", "in den letzten 3 Monaten": the words follow the count
    const lang = { lang: labels.lang, locale };
    const counted = readNumber(s.count, { kind: "count", max: CATALOG.relativeMaxCount, labels, locale });
    const many = counted.value ?? 2;
    return (
        <>
            <span className="pk-rule-subject">{fieldLabel(field, labels.core)}</span>
            <select className="pk-rule-op" name={`${formName}-op`} value={s.op} onChange={(e) => change({ op: e.target.value })} aria-label={labels.valueFilterOp} data-autofocus={first ? "" : undefined} data-testid="rule-item-op">
                {ops.map((o) => (
                    <option key={o} value={o}>
                        {o === "last" ? plural(labels.lastOp, many, lang) : words[o] ?? o}
                    </option>
                ))}
            </select>
            {s.op === "last" ? (
                <>
                    <NumberField
                        value={s.count}
                        onChange={(t) => change({ count: t }, true)}
                        onKeyDown={keys}
                        onBlur={later.now}
                        problem={counted.problem}
                        label={labels.quickCount[s.unit]}
                        testId="rule-last-count"
                        className="pk-field-label pk-count-input"
                    />
                    <select name={`${formName}-unit`} value={s.unit} onChange={(e) => change({ unit: e.target.value })} aria-label={labels.ruleUnit} data-testid="rule-last-unit">
                        {RANGE_UNITS.map((u) => (
                            <option key={u} value={u}>
                                {plural(labels.ruleUnits[u], many, lang)}
                            </option>
                        ))}
                    </select>
                </>
            ) : (
                <>
                    {value("a", label, "rule-item-value")}
                    {twin(s.op) ? (
                        <>
                            <span>{labels.valueFilterTo}</span>
                            {value("b", `${labels.valueFilterTo} ${label}`, "rule-item-value2")}
                        </>
                    ) : null}
                    {/* a blank item passes no comparison: said where "is not" would suggest otherwise, unless the rules keep the blanks */}
                    {(s.op === "!=" || s.op === "notBetween") && (compared?.blanks ?? (ctx.keepBlanks ? "include" : "exclude")) === "exclude" ? (
                        <span className="pk-hint pk-rule-note" data-testid="rule-blanks">
                            {labels.blanksOut}
                        </span>
                    ) : null}
                </>
            )}
        </>
    );
}

/**
 * A rule on the item's total: "[Count of Released] [is greater than] [3]", by a value of the view
 * (named in full; "Count of rows" when Values is empty). Applies once its numbers are there; a number
 * emptied takes the rule off and leaves the row for a new number, as on the name.
 */
function TotalRule({ rule, ctx, apply, unset, first }) {
    const { view, types, labels, locale } = ctx;
    const { choices, names } = measuresOf(view, types, labels, rule?.by);
    const [s, setS] = useState(() => ({ by: choiceIndex(choices, rule?.by), op: rule ? ruleOp(rule) : ">", a: numberText(rule?.value, locale), b: numberText(rule?.value2, locale) }));
    const later = useLater();
    const latest = useLatest({ rule, apply, unset });
    const formName = useFormName();
    const change = (patch, wait = false) => {
        const next = { ...s, ...patch };
        setS(next);
        const run = () => {
            const [a, b] = [parseNumber(next.a, locale), parseNumber(next.b, locale)];
            if (a !== null && (!twin(next.op) || b !== null)) {
                const by = choices[next.by];
                latest.current.apply({ field: ctx.field, type: "value", by: { field: by.field, agg: by.agg }, ...opOf(next.op), value: a, ...(twin(next.op) ? { value2: b } : {}) });
            } else if (latest.current.rule && emptied(patch)) {
                // a number emptied takes the rule off, as on the name (#244)
                latest.current.unset();
            }
        };
        if (wait) {
            later.later(run);
        } else {
            later.cancel();
            run();
        }
    };
    const restore = () => {
        later.cancel();
        const was = { a: numberText(rule?.value, locale), b: numberText(rule?.value2, locale) };
        if (s.a === was.a && s.b === was.b) {
            return false;
        }
        setS({ ...s, ...was });
        return true;
    };
    const keys = fieldKeys({ now: later.now, restore, back: ctx.back });
    const number = (key, label, testId, shown) => (
        <NumberField value={s[key]} onChange={(t) => change({ [key]: t }, true)} onKeyDown={keys} onBlur={later.now} problem={readNumber(s[key], { required: false, labels, locale }).problem} label={label} shown={shown} testId={testId} className="pk-field-label pk-narrow-input" />
    );
    return (
        <>
            <span className="pk-rule-subject pk-rule-lead">{fill(labels.ruleWhose, { field: fieldLabel(ctx.field, labels.core) })}</span>
            <MeasurePick choices={choices} names={names} index={s.by} onChange={(i) => change({ by: i })} label={labels.valueFilterBy} testId="value-filter-by" />
            <select className="pk-rule-op" name={`${formName}-op`} value={s.op} onChange={(e) => change({ op: e.target.value })} aria-label={labels.valueFilterOp} data-autofocus={first ? "" : undefined} data-testid="value-filter-op">
                {RULE_OPS.compare.map((o) => (
                    <option key={o} value={o}>
                        {labels.valueOps[o] ?? o}
                    </option>
                ))}
            </select>
            {number("a", labels.valueFilterNumber, "value-filter-number")}
            {twin(s.op) ? number("b", `${labels.valueFilterTo} ${labels.valueFilterNumber}`, "value-filter-number2", labels.valueFilterTo) : null}
        </>
    );
}

/**
 * A rule on the item's name: "The name [contains] [an]"; the text applies a moment after the typing
 * stops. A text emptied (or only spaces) takes the rule off and leaves the row for a new text (#159).
 */
function NameRule({ rule, ctx, apply, unset, first }) {
    const { field, labels, locale, numbers } = ctx;
    const [op, setOp] = useState(rule ? ruleOp(rule) : "contains");
    const send = (o, typed) => {
        const value = numbers ? storedNumberText(typed, locale) : typed;
        // "1.5" typed where the field then shows "1,5": the same rule
        if (rule && value === rule.value && o === ruleOp(rule)) {
            return;
        }
        if (value.trim() !== "") {
            apply({ ...textRule(field, { op: o, value, on: ctx.textOn }), ...(rule ? { blanks: rule.blanks } : {}) });
        } else if (rule) {
            unset();
        }
    };
    const text = useAppliedText(numbers ? numberItemText(rule?.value ?? "", locale) : (rule?.value ?? ""), (value) => send(op, value));
    const opName = useFormName();
    return (
        <>
            <span className="pk-rule-subject">{labels.ruleName}</span>
            <select
                className="pk-rule-op"
                name={opName}
                value={op}
                onChange={(e) => {
                    setOp(e.target.value);
                    send(e.target.value, text.text);
                }}
                aria-label={labels.condition}
                data-autofocus={first ? "" : undefined}
                data-testid="filter-condition-op"
            >
                {RULE_OPS.text.map((o) => (
                    <option key={o} value={o}>
                        {labels.labelOps[o] ?? o}
                    </option>
                ))}
            </select>
            <ClearInput
                type="text"
                value={text.text}
                onChange={text.set}
                onBlur={text.flush}
                onKeyDown={fieldKeys({ now: text.flush, restore: text.restore, back: ctx.back })}
                onClear={() => text.set("")}
                clearLabel={labels.clearText}
                aria-label={labels.conditionValue}
                placeholder={labels.conditionValue}
                maxLength={LIMITS.textValue}
                data-testid="filter-condition-text"
            />
        </>
    );
}

/** A rule the rows cannot edit (a loaded view's): its words, and that it is kept as it is; its × removes it. */
function FixedRule({ rule, ctx }) {
    return (
        <>
            <span className="pk-rule-subject">{ctx.say(rule)}</span>
            <span className="pk-hint pk-rule-note" data-testid="rule-fixed">
                {ctx.labels.ruleFixed}
            </span>
        </>
    );
}

/** An applied rule needs the whole list for a count. A draft still says when it will apply. */
function RuleResult({ result }) {
    return result ? (
        <p className={`pk-hint pk-rule-result${result.kept === 0 ? " pk-rule-result-empty" : ""}`} data-testid="rule-result">
            {result.text}
        </p>
    ) : null;
}

const ROWS = { item: ItemRule, total: TotalRule, name: NameRule, fixed: FixedRule };

/**
 * The rules of a field, all together ("and"): one row each with its "i" (what it compares, with an
 * example), its result line (what it keeps) and its ×, a new one (`draft`) while it is not complete,
 * and the buttons that add one, at most RULES_MAX per field and LIMITS.filters in the view. The quick
 * choice, when set, stands first as a line to read. `focusFirst`: opened from the search, the focus
 * on the first row (or the first button).
 */
export function RuleEditor({ ctx, rules, focusFirst, quickLine, resultOf, blanks }) {
    const { view, field, labels, locale, commit, note, fk, nameKind, noun } = ctx;
    const { explain } = useContext(HelpContext);
    const lang = { lang: labels.lang, locale };
    const [draft, setDraft] = useState(/** @type {"item" | "total" | "name" | null} */ (null));
    // counts the rows added, so a new row of the kind of the one before takes the focus too
    const [added, setAdded] = useState(0);
    // rules whose value was emptied: out of the view, each row kept in its place (`at`, its index among
    // the rows) with the focus, what is typed and the rule's blanks, until a new value applies it again
    // before the rule that followed it, its × removes the row, or a change from elsewhere draws the
    // rows again
    const [held, setHeld] = useState(/** @type {Array<{ at: number, kind: "item" | "total" | "name", blanks?: string }>} */ ([]));
    const blanksName = useFormName();
    const [info, setInfo] = useState(/** @type {number | null} */ (null));
    // rows are keyed by their place; a change the rows did not make (a quick choice, Remove, Undo)
    // draws them again from the view
    const [gen, setGen] = useState(0);
    const rulesKey = rulesKeyOf(rules);
    const [seen, setSeen] = useState(rulesKey);
    // the rules a row's own change leads to: the rows stay as they are (focus, what is typed)
    const [own, setOwn] = useState(/** @type {string | null} */ (null));
    if (rulesKey !== seen) {
        setSeen(rulesKey);
        if (rulesKey !== own) {
            setGen(gen + 1);
            setDraft(null);
            setHeld([]);
        }
    }
    const box = useRef(/** @type {HTMLFieldSetElement | null} */ (null));
    // after a removal the focus goes to the first button that adds a rule; a new rule takes it
    const focusAdd = useRef(false);
    // the rows whose × was clicked: what still waits in them (a value typed a moment ago, applied
    // when the row goes) applies nothing (#320)
    const removed = useRef(/** @type {Set<string>} */ (new Set()));
    // the view and the rows' generation shown now: a value that waits in a row applies to that view,
    // also when it applies as its row goes after a change above it (another rule's ×), so the row's
    // older view does not bring back what that change took away; a row of an older generation leaves
    // the held rows and the new one alone, since the rows were drawn again without them (#320)
    const now = useRef({ view, gen });
    useIsoLayoutEffect(() => {
        now.current = { view, gen };
    });
    useEffect(() => {
        if (focusAdd.current) {
            focusAdd.current = false;
            /** @type {HTMLElement | null | undefined} */ (box.current?.querySelector(".pk-rule-adds button:not([disabled])"))?.focus();
        }
    }, [gen]);
    useEffect(() => {
        if (draft) {
            // the new rule in view, whole (it may start below the menu's edge), and its first control focused
            const row = /** @type {HTMLElement | null | undefined} */ (box.current?.querySelector(".pk-rule:last-child"));
            /** @type {HTMLElement | null | undefined} */ (row?.querySelector("[data-autofocus]"))?.focus({ preventScroll: true });
            row?.scrollIntoView?.({ block: "nearest" });
            // a row of a fractional height may end a part of a pixel below the edge of what scrolls: whole pixels
            const scroller = row?.closest(".pk-level-body");
            if (row && scroller) {
                const over = row.getBoundingClientRect().bottom - scroller.getBoundingClientRect().bottom;
                if (over > 0) {
                    scroller.scrollTop += Math.ceil(over);
                }
            }
        }
    }, [draft, added]);
    /**
     * A new rule's row, last. A new row not yet complete stays in its place (as an emptied rule's
     * does) and applies with what it holds once its field is left, so a second rule added while the
     * first one's text still waits is a row of its own (#245).
     */
    const add = (/** @type {"item" | "total" | "name"} */ k) => {
        if (draft) {
            setHeld([...held, { at: rules.length + held.length, kind: draft }]);
        }
        setDraft(k);
        setAdded(added + 1);
    };
    const kinds = /** @type {Array<"item" | "total" | "name">} */ (["item", "total", "name"]).filter((k) => (k === "item" ? Boolean(fk.item) : k === "name" ? Boolean(nameKind) : true));
    const count = rules.length + (draft ? 1 : 0) + held.length;
    const full = count >= RULES_MAX || view.filters.length >= LIMITS.filters;
    const addText = { item: fill(labels.addRuleItem, { field: fieldLabel(field, labels.core) }), total: labels.addRuleTotal, name: labels.addRuleName };
    /** The "i" of a rule: what it compares, with an example; the total's with its scope. */
    const infoText = (rule, kind) => {
        const one = plural(noun, 1, lang);
        if (kind === "total") {
            const by = rule?.by ?? measuresOf(view, ctx.types, labels, undefined).choices[0];
            return fill(labels.ruleInfo.total, { noun: one, nouns: plural(noun, 2, lang), measure: refLabel(view, by, labels), scope: ctx.scope });
        }
        if (kind === "name") {
            return fill(labels.ruleInfo.name, { noun: one });
        }
        return fill(labels.ruleInfo[fk.item === "group" ? (fk.cyclic ? "cyclic" : "group") : fk.item ?? "group"], { noun: one });
    };
    /** A change the rows make: the rows stay as they are (no new generation). */
    const commitOwn = (next) => {
        setOwn(rulesKeyOf(filtersOf(next, field, RULE_TYPES).filter((f) => !ctx.quickFilters.includes(f))));
        commit(next, note);
    };
    const row = (rule, kind, i, isHeld = false) => {
        const Row = ROWS[kind];
        const key = `${gen}:${i}`;
        const apply = (entry) => {
            if (removed.current.has(key)) {
                return;
            }
            // a new rule on the items keeps the blanks as the others do
            // an emptied rule typed again keeps its blanks
            const was = isHeld ? held.find((h) => h.at === i) : undefined;
            const own = was?.blanks && ITEM_RULE_TYPES.includes(entry.type) ? { ...entry, blanks: was.blanks } : !rule && ctx.keepBlanks && ITEM_RULE_TYPES.includes(entry.type) ? { ...entry, blanks: "include" } : entry;
            const current = now.current.gen === gen;
            if (isHeld && current) {
                setHeld(held.filter((h) => h.at !== i));
            } else if (!rule && current) {
                setDraft(null);
            }
            // in its place: before the next row's rule
            const before = isHeld ? (rows.slice(i + 1).find((x) => x.rule)?.rule ?? null) : null;
            commitOwn(setRule(now.current.view, field, rule, own, before));
        };
        // the value emptied: the rule leaves the view, its row stays (the sections stay as they are)
        const unset = () => {
            if (rule && !removed.current.has(key)) {
                if (now.current.gen === gen) {
                    setHeld([...held, { at: i, kind, blanks: rule.blanks }].sort((a, b) => a.at - b.at));
                    ctx.keepSections();
                }
                commitOwn(setRule(now.current.view, field, rule, null));
            }
        };
        const remove = () => {
            removed.current.add(key);
            focusAdd.current = true;
            if (rule) {
                commit(setRule(view, field, rule, null), note);
            } else {
                if (isHeld) {
                    setHeld(held.filter((h) => h.at !== i));
                } else {
                    setDraft(null);
                }
                setGen(gen + 1);
                // the last row gone: the sections as the rules decide (no rule: Pick items open)
                if (rows.length === 1) {
                    ctx.releaseSections();
                }
            }
        };
        const open = info === i;
        const infoId = `${gen}-${i}`;
        return (
            <li key={key} className="pk-rule" data-testid="rule" data-kind={kind}>
                {i > 0 || quickLine ? <span className="pk-rule-and">{labels.ruleAnd}</span> : null}
                <span className="pk-rule-body">
                    <Row rule={rule} ctx={ctx} apply={apply} unset={unset} first={(focusFirst && i === 0) || (!rule && !isHeld && draft !== null)} />
                </span>
                <span className="pk-rule-tools">
                    {explain && rule?.type !== "blank" ? (
                        <button type="button" className="pk-icon-btn pk-rule-info" aria-expanded={open} aria-controls={open ? infoId : undefined} onClick={() => setInfo(open ? null : i)} aria-label={labels.explainRule} title={labels.explainRule} data-testid="rule-info">
                            <Icon name="info" size={14} />
                        </button>
                    ) : null}
                    {/* the field being typed in keeps the focus until the click: its blur would apply what
                        waits, and the menu, changed above the ×, would move it from under the pointer */}
                    <button type="button" className="pk-icon-btn pk-rule-remove" onMouseDown={(e) => e.preventDefault()} onClick={remove} aria-label={labels.removeRule} title={labels.removeRule} data-testid="rule-remove">
                        <Icon name="x" size={14} />
                    </button>
                </span>
                <RuleResult result={rule ? resultOf(rule) : { text: labels.ruleIncomplete }} />
                {open ? (
                    <p className="pk-rule-info-text" id={infoId} data-testid="rule-info-text">
                        {infoText(rule, kind)}
                    </p>
                ) : null}
            </li>
        );
    };
    // the rules, an emptied one's row in its place (so it keeps its key and the focus), the new one last
    const rows = rules.map((r) => ({ rule: r, kind: rowKind(r), isHeld: false }));
    for (const h of held) {
        rows.splice(h.at, 0, { rule: null, kind: h.kind, isHeld: true });
    }
    if (draft) {
        rows.push({ rule: null, kind: draft, isHeld: false });
    }
    // a removed row is gone once this commit is done (what waited in it was dropped as it unmounted,
    // before this effect): its key is free again for a row that takes its place later
    useEffect(() => {
        for (const key of removed.current) {
            if (!rows.some((_r, i) => key === `${gen}:${i}`)) {
                removed.current.delete(key);
            }
        }
    });
    return (
        <fieldset ref={box} className="pk-condition pk-rules" data-testid="rules">
            <legend className="pk-sr">{labels.rulesTitle}</legend>
            <p className="pk-hint">{fill(count || quickLine ? labels.rulesKeep : labels.rulesNone, { noun: plural(noun, 2, lang) })}</p>
            {count || quickLine ? (
                <ul className="pk-rule-list" role="list">
                    {quickLine ? (
                        <li className="pk-rule pk-rule-quick" data-testid="rule-quick">
                            <span>{fill(labels.quickLine, { text: quickLine })}</span>
                            <button type="button" className="pk-action" onClick={ctx.focusQuick} data-testid="rule-quick-change">
                                {labels.changeAbove}
                            </button>
                        </li>
                    ) : null}
                    {/* one list, so a new rule keeps its row (and the focus) once it applies */}
                    {rows.map((x, i) => row(x.rule, x.kind, i, x.isHeld))}
                </ul>
            ) : null}
            {blanks ? (
                <label className="pk-check pk-rules-blanks">
                    <input type="checkbox" name={`${blanksName}`} checked={blanks.on} onChange={(e) => commit(setRuleBlanks(view, field, e.target.checked), note)} data-testid="rules-blanks" />
                    <span>{fill(plural(labels.rulesBlanks, blanks.rows, lang), { rows: blanks.rows.toLocaleString(locale) })}</span>
                </label>
            ) : null}
            <div className="pk-rule-adds" role="group" aria-label={labels.addRule}>
                {kinds.map((k, i) => (
                    <button
                        key={k}
                        type="button"
                        className="pk-btn pk-small-btn"
                        disabled={full}
                        // the field being typed in keeps the focus until the click (its blur would apply what
                        // waits, and the menu, changed above the button, would move it from under the pointer)
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => add(k)}
                        data-autofocus={focusFirst && !count && i === 0 ? "" : undefined}
                        data-testid={`rule-add-${k}`}
                    >
                        <Icon name="plus" size={14} />
                        <span className="pk-btn-text">{addText[k]}</span>
                    </button>
                ))}
            </div>
            {full ? <p className="pk-hint">{fill(labels.rulesFull, { max: RULES_MAX })}</p> : null}
        </fieldset>
    );
}
