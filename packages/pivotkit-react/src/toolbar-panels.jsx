/*
 * Chart settings (the chart type and how the chart is drawn), Table settings (totals, expand and
 * collapse) and More (tips, help and the toolbar buttons that do not fit, each with its own menu).
 * They load on demand with Views and Export (menus.js).
 */

import React, { useContext, useEffect, useId, useRef, useState } from "react";
import { referenceLineRules, swapAxes } from "pivotkit-core";
import { colorsDrawn, legendEntries } from "./chart-entries.js";
import { CHART_TYPES, CHART_TYPE_NAMES, chartTypeOf } from "./chart-types.js";
import { ClearInput } from "./clear-input.jsx";
import { parseTarget } from "./menu-ops.js";
import { numberText } from "./numbers.js";
import { fill } from "./labels.js";
import { Option } from "./popover.jsx";
import { Section } from "./section.jsx";
import { HelpContext, guided } from "./help.js";
import { Shortcuts } from "./shortcuts.jsx";
import { LevelMenu, runChoice } from "./level-menu.jsx";
import { chartTopics, moreTopics, tableTopics } from "./menu-topics.js";
import { hexColor } from "./export-run.js";

function ChartTypeOptions({ view, plan, labels, onChart, close }) {
    const current = chartTypeOf(view.chart);
    // a type that needs more values than the view has (bars and lines: two) is greyed out, with why
    const short = (/** @type {string} */ p) => (CHART_TYPES[p].values ?? 0) > view.values.length && current !== p;
    return CHART_TYPE_NAMES.map((p) => (
        <Option
            key={p}
            icon={CHART_TYPES[p].icon}
            checked={view.display !== "table" && current === p}
            disabled={short(p) || undefined}
            reason={short(p) ? labels.chartNeedsValues : undefined}
            // what "Automatic" draws for this view now
            hint={p === "auto" && plan ? fill(labels.chartAutoNow, { type: labels.chartTypes[plan.name] }) : undefined}
            onSelect={() => {
                close();
                onChart(p);
            }}
            testId={`chart-${p}`}
        >
            {labels.chartTypes[p]}
        </Option>
    ));
}

/** The chart's title: applied with Enter or Apply; the × removes it at once. */
function ChartTitle({ title, labels, onDisplay }) {
    const [text, setText] = useState(title ?? "");
    // a title changed elsewhere (Undo, a link) shows here; the field keeps its element and the focus
    const [last, setLast] = useState(title);
    if (title !== last) {
        setLast(title);
        setText(title ?? "");
    }
    return (
        <form
            className="pk-inline-form"
            onSubmit={(e) => {
                e.preventDefault();
                onDisplay({ title: text.trim() || null });
            }}
        >
            <ClearInput
                type="text"
                value={text}
                onChange={setText}
                onClear={() => (title ? onDisplay({ title: null }) : undefined)}
                clearLabel={labels.clearText}
                placeholder={labels.chartTitleNone}
                aria-label={labels.chartTitle}
                maxLength={200}
                data-testid="chart-title"
            />
            <button type="submit" className="pk-btn pk-primary" disabled={(text.trim() || null) === (title ?? null)}>
                {labels.apply}
            </button>
        </form>
    );
}

/**
 * The target line's value (Display › Reference lines › Target): applied with Enter or Apply; the ×
 * and "Remove the target" remove it at once. For a value shown in percent, "25%" is a share
 * (parseTarget), a hint says how to type it, and a bare number above 1 gets a soft warning:
 * "25 is 2,500 %".
 */
function TargetField({ target, labels, locale, format, onTarget }) {
    const [text, setText] = useState(numberText(target, locale));
    // a target changed elsewhere (Undo, a link) shows here; the field keeps its element and the focus
    const [last, setLast] = useState(target);
    if (target !== last) {
        setLast(target);
        setText(numberText(target, locale));
    }
    const value = parseTarget(text, locale, format);
    const bad = text.trim() !== "" && value === null;
    const hintId = useId();
    const warnId = useId();
    // percent: a share (0.25 is 25 %); percent100: the percent itself (25 is 25 %)
    const share = /^percent(?!100)/.test(format ?? "");
    const hint = share ? labels.targetPercent : /^percent100/.test(format ?? "") ? labels.targetPercent100 : null;
    const typed = text.trim();
    const high = share && value !== null && value > 1 && !typed.endsWith("%");
    const shown = (n) => new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 2 }).format(n);
    const describedBy = [hint ? hintId : "", high ? warnId : ""].filter(Boolean).join(" ") || undefined;
    return (
        <>
            <form
                className="pk-inline-form"
                onSubmit={(e) => {
                    e.preventDefault();
                    if (!bad) {
                        onTarget(value);
                    }
                }}
            >
                <ClearInput
                    type="text"
                    inputMode="decimal"
                    value={text}
                    onChange={setText}
                    onClear={() => (target !== null ? onTarget(null) : undefined)}
                    clearLabel={labels.clearText}
                    placeholder={labels.targetNone}
                    aria-label={labels.core.referenceLines.target}
                    aria-invalid={bad || undefined}
                    aria-describedby={describedBy}
                    data-testid="chart-target"
                />
                <button type="submit" className="pk-btn pk-primary" disabled={bad || value === target}>
                    {labels.apply}
                </button>
            </form>
            {hint ? (
                <p id={hintId} className="pk-hint pk-subtitle" data-testid="target-hint">
                    {hint}
                </p>
            ) : null}
            {high ? (
                <p id={warnId} className="pk-hint pk-subtitle" role="status" data-testid="target-warning">
                    {fill(labels.targetPercentHigh, { typed, shown: shown(/** @type {number} */ (value)), share: shown(/** @type {number} */ (value) / 100) })}
                </p>
            ) : null}
            {target !== null ? (
                <button type="button" className="pk-btn" onClick={() => onTarget(null)} data-testid="target-remove">
                    {labels.targetRemove}
                </button>
            ) : null}
        </>
    );
}

/**
 * Chart settings: the types (a pick closes it), then how the chart is drawn, in levels as the other
 * menus (level-menu.jsx, menu-topics.js chartTopics): a row per topic with what is set, each opening its
 * level (Value labels, Legend, Title, Axis, Tooltip, Reference lines with its Target, Entries, Layout
 * with the groups of Rows folded or not). Each choice applies at once and the menu stays open, so the
 * chart behind it shows the change; folding the groups closes it.
 */
export function ChartSettingsPanel({ view, plan, encoded, lineChecks, labels, locale, onChart, onDisplay, close, series, colors, folding, onExpand, onCollapse }) {
    const drawn = plan ? plan.name : chartTypeOf(view.chart);
    const entries = legendEntries(drawn, series);
    // which reference lines the chart can draw: the drawn chart's checks with its numbers, else the
    // view's rules (rows and columns swapped where the chart swaps them) and a note that the chart is not drawn yet
    const lines = view.chart.referenceLines;
    const plain = plan?.chart && encoded ? referenceLineRules(plan.swap ? swapAxes(view) : view, { ...view.chart, ...plan.chart }, encoded) : { average: true, trend: true, target: true, extremes: true };
    const rules = lineChecks ?? { ...plain, notes: ["table"] };
    // the colour each series, slice or tile is drawn with, as #rrggbb, read again after each draw of the
    // chart; a name the draw leaves out (a treemap's hidden tile) keeps the colour it was drawn with last
    const [drawnColors, setDrawnColors] = useState(/** @type {Map<string, string>} */ (new Map()));
    useEffect(() => {
        const instance = colors?.chart?.current;
        if (!instance) {
            return undefined;
        }
        const ctx = instance.getDom?.()?.ownerDocument?.createElement("canvas").getContext("2d") ?? null;
        const read = () => setDrawnColors((before) => new Map([...before, ...[...colorsDrawn(instance)].map(([name, c]) => /** @type {[string, string]} */ ([name, hexColor(String(c), ctx) ?? ""]))]));
        read();
        instance.on("finished", read);
        return () => instance.off("finished", read);
    }, [colors?.chart]);
    const { guide } = useContext(HelpContext);
    const topics = chartTopics({ view, drawn, labels, entries, act: { display: onDisplay, expand: () => onExpand(labels), collapse: () => onCollapse(labels) }, lines: { rules, targetText: numberText(lines?.target, locale) }, drawnColors, folding });
    const types = (
        <Section title={labels.chartType}>
            {/* named with the type chosen ("Chart type: Automatic"), as the tab's icon shows the one drawn */}
            <div className="pk-choice-grid" role="group" aria-label={fill(labels.chartTypeIs, { type: labels.chartTypes[plan?.auto ? "auto" : drawn] })} data-testid="chart-types" {...guided(guide, "chart-types", false)}>
                <ChartTypeOptions view={view} plan={plan} labels={labels} onChart={onChart} close={close} />
            </div>
        </Section>
    );
    return (
        <LevelMenu
            name={labels.chartSettings}
            labels={labels}
            topics={topics}
            close={close}
            onPick={runChoice(close)}
            intro={types}
            panel={(id) =>
                id === "title" ? (
                    <ChartTitle title={view.chart.title} labels={labels} onDisplay={onDisplay} />
                ) : id === "linesTarget" ? (
                    <TargetField target={lines?.target ?? null} labels={labels} locale={locale} format={lineChecks?.format} onTarget={(target) => onDisplay({ referenceLines: { ...lines, target } })} />
                ) : null
            }
        />
    );
}

/**
 * Table settings (topics in menu-topics.js): the totals, then Expand all and Collapse all. A switch
 * applies at once and the menu stays open (the table behind it shows the change); Expand all and
 * Collapse all close it.
 */
export function TableSettingsPanel({ view, labels, onTotal, onExpand, onCollapse, close, folding }) {
    const topics = tableTopics({ view, labels, folding, act: { total: onTotal, expand: () => onExpand(labels), collapse: () => onCollapse(labels) } });
    return <LevelMenu name={labels.tableSettings} labels={labels} topics={topics} close={close} onPick={runChoice(close)} panel={() => null} />;
}

/**
 * More (topics in menu-topics.js): with the report's help (`help`, use-help.js) its group "Tips and
 * help", else Help first, a level with the tips' switches and the keyboard shortcuts; then a row for
 * each toolbar button that does not fit (`moved`), whose level is the button's own menu. A switch
 * keeps More open; taking the help's button out of the toolbar closes it, so the note on More shows
 * (help-button.jsx). `start`: the level More opens at (a tip that asks for Views), told to the
 * toolbar once it shows (`onStart`).
 */
export function MorePanel({ labels, tips, mod, paste, explain, help, close, moved = [], start = null, onStart }) {
    // once, when More opens
    const started = useRef(onStart);
    useEffect(() => {
        started.current?.();
    }, []);
    const topics = moreTopics({
        labels,
        tips,
        explanations: explain?.explanations ?? null,
        help: help ? { inToolbar: help.inToolbar } : null,
        moved,
        act: { tipsOn: (on) => tips.onOn(on), resetTips: () => tips.onReset(), explain: (on) => explain?.explanations?.set(on), openHelp: help?.open, helpInToolbar: help?.setInToolbar }
    });
    const panel = (id) => (id === "shortcuts" ? <Shortcuts labels={labels} mod={mod} paste={paste} /> : (moved.find((m) => m.id === id)?.panel?.(close) ?? null));
    return <LevelMenu name={labels.more} labels={labels} topics={topics} close={close} onPick={runChoice(close)} panel={panel} start={start && moved.some((m) => m.id === start) ? start : null} />;
}
