// The Table settings and More menus, including buttons that moved off the toolbar.
import { foldChoices, rowFoldTexts } from "./menu-fold.js";
import { TOTALS, totalNoEffect } from "./menu-ops.js";

/** @typedef {import("./menu-topics.js").Topic} Topic */
/** @typedef {import("./menu-topics.js").Choice} Choice */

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
 * A row's accessible name: "Filter, 3 of 12, changed" (`changedWord`: ", changed").
 * @param {string} title
 * @param {string | null | undefined} state
 * @param {boolean | undefined} changed
 * @param {string} changedWord
 */
export const rowName = (title, state, changed, changedWord) => `${title}${state ? `, ${state}` : ""}${changed ? changedWord : ""}`;
