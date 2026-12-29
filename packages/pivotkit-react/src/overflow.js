/*
 * Which toolbar buttons move into "More" (toolbar.jsx): a fixed priority (OVERFLOW_ORDER), the room
 * each button takes with the texts of the report's own language (toolbarRoom: the texts measured in
 * the toolbar's font, plus what a button has around its text) and the toolbar's width. A button moves
 * only when the room left cannot hold it: no reserve for a longer language, and a button that fits
 * stays even when one before it in the order had to go. TOOLBAR_ROOM is the estimate where nothing
 * can be measured. More is always there: its help first, then a row for each button that moved (MORE_GROUPS).
 * The "How do I…?" button (help) stands after More: short of room, it shows its "?" alone first,
 * before any button moves into More. Where even that is too wide with every button in More, Undo and
 * Redo show their icons alone, if that is enough for one line (toolbarFit). Pure, tested without a DOM.
 */

/**
 * The buttons that move into "More" when the toolbar is too narrow, first to go first: a fixed
 * priority. The order never depends on a button's own state, so a click never moves it. Data goes
 * first. Start over and Views go last: Start over holds New, which must be as easy to find as Reset,
 * and Views is where a user saves the report. "data" is the place of a Data button (loading data):
 * a toolbar without one leaves it out and pays nothing for it. Redo is not in the list: it stays next
 * to Undo, which always stays (with its icon alone, last), as do Export, More itself (its help is its
 * first entry) and the "How do I…?" button, which shows its "?" alone instead.
 */
export const OVERFLOW_ORDER = Object.freeze(["data", "startOver", "views"]);

/**
 * The groups of "More" below Help, in order, each with a rule above it: one group of rows today,
 * starting over, data, the saved views, each a row that opens its button's own menu. A button not in
 * More has no row.
 */
export const MORE_GROUPS = Object.freeze([Object.freeze(["startOver", "data", "views"])]);

/**
 * The room (em of the toolbar's font) each part of the toolbar takes, the gap after it included: the
 * estimate where the browser cannot measure (a server render, no canvas), with the longer of the
 * built-in languages' texts. The browser measures (toolbarRoom). `helpShort`: the help's button with
 * its "?" alone; `undoBare`, `redoBare`: Undo and Redo with their icons alone.
 */
export const TOOLBAR_ROOM = Object.freeze({
    fields: 6.4,
    undo: 8.75,
    redo: 9.15,
    startOver: 10.9,
    data: 7.4,
    views: 9.1,
    export: 7.5,
    more: 7.2,
    help: 9.2,
    helpShort: 2.9,
    undoBare: 2.9,
    redoBare: 2.9
});

/** These have a text and an icon. The remaining buttons also have a menu caret. */
const TEXT_BUTTONS = Object.freeze(["fields", "undo", "redo", "help"]);

/**
 * The label of each toolbar button in the language of the report.
 * @param {any} labels
 * @returns {Record<string, string>}
 */
export function toolbarTexts(labels) {
    const text = (v) => (typeof v === "string" ? v : "");
    return {
        fields: text(labels.showFields),
        undo: text(labels.undo),
        redo: text(labels.redo),
        startOver: text(labels.startOver),
        views: text(labels.views),
        data: text(labels.data),
        export: text(labels.exportLabel),
        more: text(labels.more),
        help: text(labels.helpButton)
    };
}

/**
 * The room (px) each part takes with its text: what a button has around its text (`chrome`:
 * a text button's, a menu button's; measured from those on screen) plus the text (`measure`,
 * in the toolbar's font) plus the gap after it.
 * @param {ReturnType<typeof toolbarTexts>} texts
 * @param {(text: string) => number} measure
 * @param {{ text: number, menu: number, gap: number, icon?: number, least?: number, alone?: number, bare?: number }} chrome
 *   `icon`: a button around its icon alone (`text` without the room between icon and text), `least`: a
 *   button's least width (a finger's on a touch screen), `alone`: the help's button with its "?"
 *   alone, `bare`: Undo with its icon alone, each measured where it shows so
 * @returns {Record<string, number>}
 */
export function toolbarRoom(texts, measure, chrome) {
    const room = /** @type {Record<string, number>} */ ({});
    for (const id of Object.keys(texts)) {
        const around = TEXT_BUTTONS.includes(id) ? chrome.text : chrome.menu;
        room[id] = around + measure(texts[id]) + chrome.gap;
    }
    // the help's button with its "?" alone, Undo and Redo with their icons alone: as drawn, else a
    // button with its icon only, at least as wide as a button may be
    const iconOnly = Math.max(chrome.icon ?? chrome.text, chrome.least ?? 0);
    room.helpShort = (chrome.alone ?? iconOnly) + chrome.gap;
    // Undo and Redo bare: until drawn so, as wide as the help's "?" alone, which the same rule draws
    room.undoBare = (chrome.bare ?? chrome.alone ?? iconOnly) + chrome.gap;
    room.redoBare = room.undoBare;
    return room;
}

/**
 * The room every part but the movable buttons takes: Undo, Redo (with their icons alone where `bare`),
 * Export, More, the Fields button of a narrow report and the help's button as wide as `help`.
 * @param {boolean} narrow
 * @param {Readonly<Record<string, number>>} room
 * @param {number} help
 * @param {boolean} [bare]
 */
const fixedRoom = (narrow, room, help, bare = false) => (narrow ? room.fields : 0) + (bare ? room.undoBare + room.redoBare : room.undo + room.redo) + room.export + room.more + help;

/**
 * Which entries of OVERFLOW_ORDER go into "More" in a toolbar `width` wide, whether the help's button
 * shows its "?" alone (`short`) and whether Undo and Redo show their icons alone (`bare`). The help's
 * button goes short first, where it does not fit with its text beside every other button; then the
 * buttons go as overflowHidden() says, beside the "?"; last, where every one of them is in More and
 * Undo, Redo, Export, More and the "?" still do not fit, Undo and Redo lose their texts: only where
 * that makes them fit one line. Where it does not, the toolbar takes two lines with their texts.
 * @param {number} width  in the unit of `room`
 * @param {boolean} narrow  the report is narrow: the Fields button is there too
 * @param {ReadonlyArray<string>} present  the entries of OVERFLOW_ORDER this toolbar has
 * @param {Readonly<Record<string, number>>} room
 * @param {boolean} help  the help's button is in the toolbar
 * @returns {{ hidden: string[], short: boolean, bare: boolean }}
 */
export function toolbarFit(width, narrow, present, room, help) {
    const order = OVERFLOW_ORDER.filter((id) => present.includes(id));
    const all = order.reduce((sum, id) => sum + (room[id] ?? 0), 0);
    const short = help && fixedRoom(narrow, room, room.help) + all > width;
    const helpRoom = help ? (short ? room.helpShort : room.help) : 0;
    const hidden = overflowHidden(width, narrow, present, room, helpRoom);
    const bare = hidden.length === order.length && fixedRoom(narrow, room, helpRoom) > width && fixedRoom(narrow, room, helpRoom, true) <= width;
    return { hidden, short, bare };
}

/**
 * Give each button room in reverse overflow order. When one cannot fit, a smaller button
 * can still use the remaining room. Return the hidden buttons in overflow order.
 * @param {number} width  in the unit of `room` (em for TOOLBAR_ROOM, px for toolbarRoom)
 * @param {boolean} narrow  the report is narrow: the Fields button is there too
 * @param {ReadonlyArray<string>} present  the entries of OVERFLOW_ORDER this toolbar has
 * @param {Readonly<Record<string, number>>} [room]
 * @param {number} [help]  the room the help button takes (its "?" alone where helpShort says so; 0 without it)
 * @returns {string[]}  in the order of OVERFLOW_ORDER
 */
export function overflowHidden(width, narrow, present, room = TOOLBAR_ROOM, help = 0) {
    const fixed = fixedRoom(narrow, room, help);
    const order = OVERFLOW_ORDER.filter((id) => present.includes(id));

    let used = 0;
    const hidden = [];
    for (const id of order.reverse()) {
        const next = used + (room[id] ?? 0);
        if (fixed + next <= width) {
            used = next;
        } else {
            hidden.unshift(id);
        }
    }
    return hidden;
}
