// The Filter level's summary and the name of the items it counts.
import React from "react";
import { fill, plural } from "./labels.js";
import { dayText, isoDay } from "./names.js";
import { resetFilter } from "./menu-ops.js";

/** The noun of a field's items by its grouping: "months", "years", "values" for a number, "items". */
export function nounOf(fk, labels) {
    const unit = fk.unit;
    const key = unit === null ? (fk.item === "number" ? "value" : fk.item === "date" ? "date" : "item") : unit === "bin" ? "range" : unit === "day" ? "day" : unit.replace(/^year(.)/, (_m, c) => c.toLowerCase());
    return Object.hasOwn(labels.nouns, key) ? labels.nouns[key] : labels.nouns.item;
}

/**
 * The summary card: the first line in bold (all shown, some shown, nothing shown), the reasons with
 * their counts (or, with nothing shown, the one reason and the nearest value), the rows and the data's
 * dates, Reset filter at the right.
 */
export function Summary({ ctx, state }) {
    const { labels, locale, view, field } = ctx;
    const { shown, total, noun, unpicked, byQuick, byRules, byTotals, rows, rowsAll, span, yearsText, empty, quickWords } = state;
    const number = (n) => n.toLocaleString(locale);
    const lang = { lang: labels.lang, locale };
    const head = shown === 0 ? labels.summaryNone : shown === total ? fill(labels.summaryAll, { total: number(total), noun: plural(noun, total, lang) }) : fill(labels.summarySome, { shown: number(shown), total: number(total), noun: plural(noun, total, lang) });
    const why = [];
    if (shown === 0 && empty) {
        why.push(empty);
    } else {
        if (unpicked) {
            why.push(fill(labels.summaryPicks, { count: number(unpicked) }));
        }
        if (byQuick) {
            why.push(fill(labels.summaryQuick, { count: number(byQuick), quick: quickWords }));
        }
        // the form by the number of rules, the count the items they leave out
        if (byRules) {
            why.push(fill(plural(labels.summaryRules, state.itemRules, lang), { items: number(byRules) }));
        }
        if (byTotals) {
            why.push(fill(plural(labels.summaryTotals, state.totalRules, lang), { items: number(byTotals) }));
        }
    }
    const meta = [fill(labels.summaryRows, { rows: number(rows), total: number(rowsAll) })];
    if (span) {
        meta.push(fill(labels.summaryData, { range: `${dayText(isoDay(span.min), locale)} – ${dayText(isoDay(span.max), locale)}` }));
    }
    if (yearsText) {
        meta.push(yearsText);
    }
    return (
        <div className="pk-filter-summary">
            <div className={`pk-summary-card${!state.truncated && shown === 0 ? " pk-summary-empty" : ""}`} role="status" data-testid="filter-summary">
                <p className="pk-summary-head" data-testid="filter-summary-head">
                    {state.truncated ? labels.partialList : head}
                </p>
                {!state.truncated ? (
                    <p className="pk-summary-why" data-testid="filter-summary-why">
                        {why.length ? why.join(" · ") : state.rules ? labels.summaryKept : quickWords ? fill(labels.summaryQuickOnly, { quick: quickWords }) : labels.summaryOk}
                    </p>
                ) : null}
                <p className="pk-summary-meta" data-testid="filter-summary-meta">
                    {meta.join(" · ")}
                </p>
                <button type="button" className="pk-action pk-summary-reset" disabled={!state.canReset} onClick={() => ctx.act(resetFilter(view, field), "section-picks")} data-testid="filter-reset">
                    {labels.resetFilter}
                </button>
            </div>
        </div>
    );
}
