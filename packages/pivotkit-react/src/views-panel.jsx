/*
 * The Views menu and its forms for saving, sharing and loading a view. LoadCheck also asks about
 * a view opened from a link. Loaded with the menus (menus.js).
 */

import React, { useEffect, useId, useRef, useState } from "react";
import { VIEW_FILE_LIMITS } from "pivotkit-core";
import { ClearInput } from "./clear-input.jsx";
import { useFormName } from "./dom.js";
import { Icon } from "./icons.jsx";
import { fill, hostFailure } from "./labels.js";
import { paramsText } from "./share.js";
import { shareActions } from "./share-actions.js";
import { LevelMenu, runChoice } from "./level-menu.jsx";
import { afterDelete, entryIds } from "./menu-topics.js";
import { canSaveAs, isLoadedEntry, saveAsTarget, saveTarget } from "./view-save.js";
import { storeViews } from "./view-store.js";

/**
 * A question in place of what asked it (Save as onto a name that is taken; in a level of its own:
 * delete or publish a view, Save over a shared view):
 * it takes the focus on Cancel, so Enter never writes over a view by accident; Cancel (`onNo`) gives
 * the focus back to whatever comes in its place.
 * @param {{ question: string, action: string, cancel: string, onYes: () => void, onNo: () => void, testId: string, yesId: string, noId: string,
 *   danger?: boolean, busy?: boolean, focusYes?: boolean }} props  `busy`: while the host answers, both wait;
 *   `focusYes`: the action takes the focus (a delete or a publish the user just asked for), not Cancel
 */
function Confirm({ question, action, cancel, onYes, onNo, testId, yesId, noId, danger = false, busy = false, focusYes = false }) {
    const no = useRef(/** @type {HTMLButtonElement | null} */ (null));
    const yes = useRef(/** @type {HTMLButtonElement | null} */ (null));
    useEffect(() => {
        (focusYes ? yes : no).current?.focus({ preventScroll: true });
    }, [focusYes]);
    return (
        <div className="pk-confirm pk-save-confirm" role="group" aria-label={question} data-testid={testId}>
            <span className="pk-confirm-text">{question}</span>
            <button ref={yes} type="button" className={danger ? "pk-btn pk-danger-btn" : "pk-btn pk-primary"} disabled={busy} data-autofocus={focusYes ? "" : undefined} data-testid={yesId} onClick={onYes}>
                {action}
            </button>
            <button ref={no} type="button" className="pk-btn" disabled={busy} data-autofocus={focusYes ? undefined : ""} data-testid={noId} onClick={onNo}>
                {cancel}
            </button>
        </div>
    );
}

/**
 * Save the view under a name (Save as). A name that is taken asks first, in place of the field
 * (`resolve`: view-save.js's saveAsTarget): Replace writes over that view, Cancel goes back to the
 * field with the name in it. A save closes the menu, as Save "…" does (the focus goes back to its
 * button); the note says whether it was saved.
 * @param {{ labels: any, button: string, onSave: (name: string, target: any) => unknown, resolve: (name: string) => any, close: () => void }} props
 */
function SaveView({ labels, button, onSave, resolve, close }) {
    const [name, setName] = useState("");
    // the save that would replace a view, while the question is open
    const [asking, setAsking] = useState(/** @type {any} */ (null));
    const field = useRef(/** @type {HTMLInputElement | null} */ (null));
    const asked = useRef(false);
    useEffect(() => {
        // Cancel gives the focus back to the field (the question took it)
        if (asking) {
            asked.current = true;
        } else if (asked.current) {
            field.current?.focus({ preventScroll: true });
        }
    }, [asking]);
    if (asking) {
        return (
            <Confirm
                question={fill(labels.replaceConfirm, { name: asking.name })}
                action={labels.replaceAction}
                cancel={labels.cancel}
                testId="replace-confirm"
                yesId="confirm-replace"
                noId="cancel-replace"
                onYes={() => {
                    close();
                    onSave(asking.name, asking.target);
                }}
                onNo={() => setAsking(null)}
            />
        );
    }
    return (
        <form
            className="pk-inline-form"
            onSubmit={(e) => {
                e.preventDefault();
                const wanted = name.trim();
                const target = wanted ? resolve(wanted) : null;
                if (target?.replaces) {
                    setAsking({ name: wanted, target });
                } else if (target) {
                    close();
                    onSave(wanted, target);
                }
            }}
        >
            <ClearInput type="text" value={name} onChange={setName} clearLabel={labels.clearText} placeholder={labels.viewName} aria-label={labels.viewName} maxLength={120} data-testid="saved-view-name" inputRef={field} />
            <button type="submit" className="pk-btn pk-primary" disabled={!name.trim()}>
                {button}
            </button>
        </form>
    );
}

/**
 * Before a view for other data is applied: what does not fit, and the choices (load it anyway, let
 * the host switch to its data and load it there, or cancel). Names from the file are text only. It
 * takes the focus when it appears (it replaces the form the focus was in), unless `quiet` (a link at
 * the page's load: the focus stays where the page put it).
 * @param {{ check: { lines: string[], load: () => void, switchTo?: { name: string, run: () => void } }, labels: any, onCancel: () => void, close: () => void, title?: string, quiet?: boolean }} props
 */
export function LoadCheck({ check, labels, onCancel, close, title, quiet = false }) {
    const titleId = useId();
    const first = useRef(/** @type {HTMLButtonElement | null} */ (null));
    useEffect(() => {
        if (!quiet) {
            first.current?.focus({ preventScroll: true });
        }
    }, [quiet]);
    return (
        <div className="pk-load-check" role="group" aria-labelledby={titleId} data-testid="load-check">
            <p id={titleId} className="pk-load-check-title">
                <Icon name="info" size={16} />
                <span>{title ?? labels.loadCheckTitle}</span>
            </p>
            <ul className="pk-load-check-lines">
                {check.lines.map((line, i) => (
                    <li key={i}>{line}</li>
                ))}
            </ul>
            <div className="pk-load-check-actions">
                {check.switchTo ? (
                    <button ref={first} type="button" className="pk-btn pk-primary" data-autofocus="" data-testid="load-switch" onClick={() => { close(); check.switchTo?.run(); }}>
                        {fill(labels.switchAndLoad, { source: check.switchTo.name })}
                    </button>
                ) : null}
                <button ref={check.switchTo ? undefined : first} type="button" className={check.switchTo ? "pk-btn" : "pk-btn pk-primary"} data-autofocus={check.switchTo ? undefined : ""} data-testid="load-anyway" onClick={() => { close(); check.load(); }}>
                    {labels.loadAnyway}
                </button>
                <button type="button" className="pk-btn" data-testid="load-cancel" onClick={onCancel}>
                    {labels.cancel}
                </button>
            </div>
            {check.switchTo ? <p className="pk-hint">{labels.switchStartsFresh}</p> : null}
        </div>
    );
}

/**
 * "Open view file…": a view file, a view pasted as JSON or a link, or a .pivotkit.json file. Nothing
 * changes until it is loaded; what cannot be used is said in the panel; a view for other data asks
 * first (LoadCheck); what was left out after the load is said above the result.
 */
function LoadView({ labels, onLoadText, close }) {
    const [text, setText] = useState("");
    const [problem, setProblem] = useState(/** @type {string | null} */ (null));
    const [check, setCheck] = useState(/** @type {any} */ (null));
    const [busy, setBusy] = useState(false);
    const file = useRef(/** @type {HTMLInputElement | null} */ (null));
    const field = useRef(/** @type {HTMLTextAreaElement | null} */ (null));
    const problemId = useId();
    const fileName = useFormName();
    // opened from its menu entry, which is gone now: the focus goes into the field
    useEffect(() => {
        if (!check) {
            field.current?.focus({ preventScroll: true });
        }
    }, [check]);
    const load = async (value) => {
        setBusy(true);
        const outcome = await onLoadText(value);
        setBusy(false);
        if (typeof outcome === "string") {
            setProblem(outcome);
        } else if (outcome) {
            setCheck(outcome);
        } else {
            close();
        }
    };
    if (check) {
        return <LoadCheck check={check} labels={labels} onCancel={() => setCheck(null)} close={close} />;
    }
    return (
        <form
            className="pk-inline-form pk-load-view"
            onSubmit={(e) => {
                e.preventDefault();
                load(text);
            }}
        >
            <p className="pk-hint">{labels.loadViewHint}</p>
            <ClearInput
                multiline
                value={text}
                onChange={(v) => {
                    setText(v);
                    setProblem(null);
                }}
                clearLabel={labels.clearText}
                aria-label={labels.loadViewText}
                placeholder={labels.loadViewText}
                rows={4}
                spellCheck={false}
                aria-invalid={problem ? true : undefined}
                aria-describedby={problem ? problemId : undefined}
                data-testid="load-view-text"
                inputRef={field}
            />
            {problem ? (
                <p id={problemId} className="pk-form-problem" role="alert" data-testid="load-view-problem">
                    {problem}
                </p>
            ) : null}
            <input
                ref={file}
                type="file"
                name={`${fileName}-file`}
                accept="application/json,.json"
                className="pk-sr"
                tabIndex={-1}
                aria-hidden="true"
                aria-label={labels.chooseFile}
                data-testid="load-view-file"
                onChange={async (e) => {
                    const chosen = e.target.files?.[0];
                    e.target.value = "";
                    if (chosen) {
                        let content;
                        try {
                            content = chosen.size > VIEW_FILE_LIMITS.text ? null : await chosen.text();
                        } catch {
                            content = null;
                        }
                        if (content === null) {
                            setProblem(chosen.size > VIEW_FILE_LIMITS.text ? labels.viewFailed.tooLarge : labels.viewFailed.file);
                        } else {
                            load(content);
                        }
                    }
                }}
            />
            <button type="button" className="pk-btn" onClick={() => file.current?.click()} disabled={busy} data-testid="load-view-choose">
                <Icon name="file" />
                <span className="pk-btn-text">{labels.chooseFile}</span>
            </button>
            <button type="submit" className="pk-btn pk-primary" disabled={busy || !text.trim()} data-testid="load-view-apply">
                {labels.load}
            </button>
        </form>
    );
}

/**
 * What the Views menu's buttons do, from what the report passes (use-saved-views.js: actions): save
 * the view under a new name (the host's onSaveTemplate wins over the browser store), save the loaded
 * view where it is kept (view-save.js), delete an entry (a host's goes to
 * its onDeleteTemplate, a stored one to the store) and publish a user's view (onPublishTemplate, when
 * the host allows it). Each says "saved", "deleted" or "published" when it is kept (a promise
 * resolved), or why not; the delete and the publish resolve to whether they were kept.
 * @param {any} ctx
 * @param {any} labels  with the menus' texts
 */
function viewActions(ctx, labels) {
    const run = (task, done, failed, rejected, name) =>
        Promise.resolve()
            .then(task)
            .then(
                () => {
                    ctx.announce(fill(done, { name }));
                    return true;
                },
                (e) => {
                    ctx.announce(hostFailure(failed, rejected, e), { tone: "error" });
                    return false;
                }
            );
    const write = (change) => storeViews(ctx.viewsText, change, labels, ctx.locale, ctx.keep);
    /**
     * One save (view-save.js: a SaveWrite), said as "saved" or why not; once kept, the view as it was
     * at the click is that saved view (a slow host's answer may come after further changes). The view
     * is the one shown, normalized against the data by the history, as every view the report hands out.
     */
    const save = (target, name) => {
        const key = ctx.viewKey;
        return run(
            () =>
                target.kind === "publish"
                    ? ctx.onPublish(name, ctx.view, { source: ctx.source })
                    : target.kind === "host"
                      ? ctx.onSave(name, ctx.view, { scope: "user", source: ctx.source })
                      : write({ name, view: ctx.view, sourceId: ctx.sourceId, sheet: ctx.sheet, replace: target.at }),
            labels.toastSaved,
            labels.toastSaveFailed,
            labels.toastSaveRejected,
            name
        ).then((ok) => ok && ctx.onSaved({ name, scope: target.kind === "publish" ? "shared" : "user", store: target.kind === "store", storeSource: target.kind === "store" ? target.storeSource : null, storeSheet: target.kind === "store" ? storedSheet(target, ctx) : null }, key));
    };
    return {
        // Save and Save as: where to is view-save.js's (the host's onSaveTemplate wins over the store)
        save,
        remove: ctx.onDelete || ctx.store ? (t) => run(() => (t.at !== undefined ? write({ remove: t.at, removeName: t.name }) : ctx.onDelete(t.name, { scope: t.scope })), labels.toastDeleted, labels.toastDeleteFailed, labels.toastDeleteRejected, t.name) : null,
        // a view of the menu is published with the data it was made for, which is the data shown unless
        // the entry names other data (a view of the browser store kept for another file or sheet)
        publish: ctx.onPublish ? (t) => run(() => ctx.onPublish(t.name, ctx.normalized(t.view), { source: entrySource(t, ctx.source) }), labels.toastPublished, labels.toastPublishFailed, labels.toastPublishRejected, t.name) : null
    };
}

/**
 * The data an entry of the Views menu was made for, as the host's callbacks get a source: the browser
 * store's by its id and sheet, a host's view file's source id and sheet (named as the data shown when
 * it is that data); the data shown when the entry names none (a host's view, which the host lists for
 * the data shown; a view of the browser store saved without data), as onSaveTemplate gets it.
 * @param {{ sourceId?: string, sheetOf?: string, fileSource?: string, sheet?: string }} t
 * @param {{ id: string, name?: string, params?: Record<string, string> } | null | undefined} shown
 */
const entrySource = (t, shown) => {
    const id = t.sourceId ?? t.sheetOf ?? t.fileSource;
    if (!id) {
        return shown ?? null;
    }
    return { id, ...(shown?.id === id && shown.name ? { name: shown.name } : {}), ...(t.sheet ? { params: { sheet: t.sheet } } : {}) };
};

/**
 * The sheet a save into the browser store leaves its view with: the sheet shown when the view is
 * stored for the data shown (a new one, or one saved before views named their sheet, which takes it:
 * view-store.js), else the sheet it had.
 * @param {{ storeSource: string | null, storeSheet?: string | null }} target
 * @param {{ sourceId?: string, sheet?: string | null }} ctx
 */
const storedSheet = (target, ctx) => (target.storeSource && target.storeSource === ctx.sourceId ? (ctx.sheet ?? null) : (target.storeSheet ?? null));

/**
 * The note under Share: what leaves the report with a view (filter values can be values of the data).
 * With a server, a link keeps parameters in its address: it says which, before whose rights apply.
 * @param {{ canLink?: boolean, keepQuery?: Array<[string, string]>, keepTitles?: unknown }} share
 * @param {any} labels
 */
function shareNote(share, labels) {
    const params = share.canLink ? paramsText(share.keepQuery ?? [], share.keepTitles) : "";
    return params ? `${fill(labels.shareKeeps, { params })} ${labels.sharePrivacy}` : labels.sharePrivacy;
}

/**
 * The sheet a saved view's entry names, while a workbook's sheet is shown; else null. Two views of one
 * name can be kept, one per sheet, so the sheet is part of the entry's name (#1466) and of its Delete,
 * Publish and their questions (#1472).
 * @param {{ sheet?: string | null }} view
 * @param {string | null | undefined} shown  the sheet shown now
 */
const sheetOf = (view, shown) => (view.sheet && shown ? view.sheet : null);

/**
 * The question a level of the Views menu asks before a change: Save over a shared view, or Delete or
 * Publish of an entry, which names the entry's sheet where the menu shows it (sheetOf); null while
 * none is asked.
 * @param {{ kind: "delete" | "publish" | "replaceShared", t?: any } | null} asking
 * @param {any} actions
 * @param {any} labels
 */
function questionOf(asking, actions, labels) {
    if (!asking) {
        return null;
    }
    if (asking.kind === "replaceShared") {
        return { text: fill(labels.replaceSharedConfirm, { name: actions.loaded?.name }), action: labels.replaceAction, testId: "replace-shared-confirm", yesId: "confirm-replace-shared", noId: "cancel-replace-shared" };
    }
    const sheet = sheetOf(asking.t, actions.sheet);
    const publish = asking.kind === "publish";
    const text = publish ? (sheet ? labels.publishConfirmSheet : labels.publishConfirm) : sheet ? labels.deleteConfirmSheet : labels.deleteConfirm;
    return { text: fill(text, { name: asking.t.name, sheet }), action: publish ? labels.publishAction : labels.deleteAction, testId: `${asking.kind}-confirm`, yesId: `confirm-${asking.kind}`, noId: `cancel-${asking.kind}` };
}

/**
 * The Views menu in levels: what persists, as one list to scan in groups - "This view" (Save the
 * loaded view under its name, or why not; Save as…), "Shared views" (the host's, for everyone) and
 * "My views" (the user's own: the host's or the browser store's), each shown only when it has entries
 * ("My views" also when the user can save), then "Share this view" (copy a link or the JSON, download
 * the view file, open one). Save as…, Open view file… and the questions before a change open levels
 * of their own. (Starting over, New and Reset, is the toolbar's Start over.) An
 * entry loads its view; a deletable one has Delete next to it, a user's view Publish when the host
 * allows it, a shared one that is not deletable the "i" that says who changes shared views. Delete,
 * publish and Save over a shared view ask first, in a level; the entry changes only when the host's
 * callback (or the browser store) has finished, and the focus goes back to the entry in that place
 * (the next one after a delete). Names need not be unique: every entry is shown, keyed by its group,
 * its name and how often the name came before.
 * @param {{ templates: import("./templates.js").TemplateEntry[], labels: any, onLoad: (t: any) => void, actions: any, close: () => void, share?: any }} props
 */
export function ViewsPanel({ templates, labels, onLoad, actions, close, share }) {
    const { save, remove: onDelete, publish: onPublish } = viewActions(actions, labels);
    const can = { host: Boolean(actions.onSave), store: Boolean(actions.store), publish: Boolean(onPublish), sourceId: actions.sourceId, sheet: actions.sheet ?? null };
    const target = saveTarget(actions.loaded, templates, can, actions.empty);
    // "My views" says where they are kept while the browser store takes the saves
    const store = actions.store && !actions.onSave;
    // the question a level asks: delete or publish an entry, or Save over a shared view
    const [asking, setAsking] = useState(/** @type {{ kind: "delete" | "publish" | "replaceShared", t?: any, focus?: string } | null} */ (null));
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        // the link module, before a click asks for it: a copy right in the click is allowed everywhere
        share?.prepare?.();
    }, [share]);
    // the "i" on a shared view says who changes shared views: only where someone here can (a shared
    // view the host lets delete, or Publish), so no report claims admins it does not have
    const sharedChange = Boolean(onPublish) || templates.some((t) => t.scope === "shared" && t.deletable);
    const ids = entryIds(templates);
    const group = (scope) => templates.flatMap((t, at) => (t.scope === scope ? [at] : []));
    /** @returns {import("./menu-topics.js").Choice} */
    const entry = (at, list) => {
        const t = templates[at];
        const id = ids[at];
        // after a delete the focus goes to the entry that takes its place
        const next = afterDelete(list, list.indexOf(at));
        const ask = (kind, focus) => () => setAsking({ kind, t, focus });
        const sheet = sheetOf(t, actions.sheet);
        const named = sheet ? fill(labels.viewOnSheet, { name: t.name, sheet }) : t.name;
        return {
            id,
            testId: `saved-view-${t.name}`,
            text: t.name,
            ...(sheet ? { note: fill(labels.viewSheet, { sheet }), noteInName: true } : {}),
            icon: "bookmark",
            current: isLoadedEntry(t, actions.loaded),
            closes: true,
            run: () => onLoad(t),
            info: t.scope === "shared" && sharedChange && !(onDelete && t.deletable) ? "sharedView" : undefined,
            actions: [
                ...(onPublish && t.scope === "user" ? [{ id: `publish:${id}`, testId: `publish-view-${t.name}`, text: t.name, label: fill(labels.publishView, { name: named }), icon: "share", open: "confirm", backTo: `item:${id}`, run: ask("publish", `item:${id}`) }] : []),
                ...(onDelete && t.deletable ? [{ id: `delete:${id}`, testId: `delete-view-${t.name}`, text: t.name, label: fill(labels.deleteView, { name: named }), icon: "trash", open: "confirm", backTo: `item:${id}`, run: ask("delete", next === undefined ? undefined : `item:${ids[next]}`) }] : [])
            ]
        };
    };
    const shared = group("shared");
    const mine = group("user");
    /** @type {import("./menu-topics.js").Choice[]} */
    const thisView = [];
    if (target) {
        thisView.push({
            id: "save-loaded",
            text: fill(labels.saveNamed, { name: actions.loaded.name }),
            icon: "save",
            disabled: target.kind === null,
            reason: target.kind === null ? labels[target.why] : undefined,
            // over a shared view: asked first, everyone sees the change
            ...(target.kind === "publish" ? { open: "confirm", run: () => setAsking({ kind: "replaceShared" }) } : { closes: true, run: () => save(target, actions.loaded.name) })
        });
    }
    if (canSaveAs(can)) {
        thisView.push({ id: "save-as", text: actions.loaded ? labels.saveAs : `${labels.saveView}…`, icon: "save", open: "saveAs" });
    }
    const act = share ? shareActions(share, labels) : null;
    const question = questionOf(asking, actions, labels);
    /** @type {import("./menu-topics.js").Topic[]} */
    const topics = [
        ...(thisView.length ? [{ id: "thisView", title: labels.thisView, kind: /** @type {const} */ ("inline"), titled: true, groups: [{ choices: thisView }] }] : []),
        ...(shared.length ? [{ id: "sharedViews", title: labels.sharedViews, kind: /** @type {const} */ ("inline"), titled: true, groups: [{ choices: shared.map((at) => entry(at, shared)) }] }] : []),
        ...(mine.length || canSaveAs(can) || !shared.length
            ? [
                  {
                      id: "myViews",
                      title: labels.myViews,
                      kind: /** @type {const} */ ("inline"),
                      titled: true,
                      groups: [{ choices: mine.map((at) => entry(at, mine)) }],
                      // empty: one line, with the store's note in short
                      note: mine.length ? (store ? labels.storeNote : null) : store ? labels.noViewsStore : labels.noViews,
                      noteId: store ? "store-note" : undefined
                  }
              ]
            : []),
        ...(act
            ? [
                  {
                      id: "share",
                      title: labels.shareThisView,
                      kind: /** @type {const} */ ("inline"),
                      titled: true,
                      groups: [
                          {
                              choices: [
                                  ...(share.canLink ? [{ id: "copy-link", text: labels.copyLink, icon: "link", closes: true, run: act.copyLink }] : []),
                                  { id: "copy-json", text: labels.copyJson, icon: "copy", closes: true, run: act.copyJson },
                                  { id: "download-view", text: labels.downloadView, icon: "download", closes: true, run: act.download },
                                  { id: "load-view", text: labels.loadView, icon: "upload", open: "load" }
                              ]
                          }
                      ],
                      // what leaves the report with a view: filter values can be values of the data
                      note: shareNote(share, labels),
                      noteId: "share-privacy"
                  }
              ]
            : []),
        { id: "saveAs", title: labels.saveAs, levelTitle: (actions.loaded ? labels.saveAs : labels.saveView).replace(/…$/, ""), kind: "panel", hidden: true },
        { id: "load", title: labels.loadView, levelTitle: labels.loadView.replace(/…$/, ""), kind: "panel", hidden: true },
        { id: "confirm", title: question?.action ?? "", kind: "panel", hidden: true }
    ];
    const panel = (id, back) => {
        if (id === "saveAs") {
            return <SaveView labels={labels} button={actions.loaded ? labels.saveAs.replace(/…$/, "") : labels.save} onSave={(name, t) => save(t, name)} resolve={(name) => saveAsTarget(name, templates, can)} close={close} />;
        }
        if (id === "load" && act) {
            return <LoadView labels={labels} onLoadText={act.loadText} close={close} />;
        }
        if (id === "confirm" && question && asking) {
            return (
                <Confirm
                    question={question.text}
                    action={question.action}
                    cancel={labels.cancel}
                    danger={asking.kind === "delete"}
                    focusYes={asking.kind !== "replaceShared"}
                    busy={busy}
                    testId={question.testId}
                    yesId={question.yesId}
                    noId={question.noId}
                    onNo={() => back()}
                    onYes={async () => {
                        if (asking.kind === "replaceShared") {
                            close();
                            save(target, actions.loaded.name);
                            return;
                        }
                        setBusy(true);
                        const ok = await (asking.kind === "publish" ? onPublish : onDelete)?.(asking.t);
                        setBusy(false);
                        if (ok) {
                            back(asking.focus);
                        }
                    }}
                />
            );
        }
        return null;
    };
    return <LevelMenu name={labels.views} labels={labels} topics={topics} close={close} onPick={runChoice(close)} panel={panel} focusAgain={templates.length} />;
}
