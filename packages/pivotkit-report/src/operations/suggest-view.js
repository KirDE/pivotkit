import { normalize, toViewFile, validate } from "pivotkit-core";
import { defineOperation } from "./definition.js";
import { findingText } from "./findings.js";
import { describedFor, noteFinding, viewOfLayout } from "./layout.js";
import { FINDINGS, LAYOUT, SOURCE, USES, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, isEncoded, sourceData, usesOf, viewOnly } from "./view-input.js";

export const SUGGEST_VIEW = defineOperation({
    name: "suggest_view",
    title: "Suggest a draft view",
    description: "Makes a draft view from a source's fields, marked as a draft: rows the first text field with few values, columns a date grouped by its span (by quarter where the server does not show the date; or the next such text field), values the first number that is no identifier, summed. A layout replaces the parts it gives (values: [{ field, agg: \"average\" }]). The rules read types and counts, not meaning: check the draft with the user before render_view.",
    cli: "describe",
    http: { method: "POST", path: "/views/suggest" },
    needs: ["data"],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object({ source: SOURCE, layout: LAYOUT }, ["source"]),
    output: object(
        {
            ok: { type: "boolean" },
            findings: FINDINGS,
            view: { type: "object", description: "The draft as a view file (name \"Draft: ...\"), for validate_view, render_view or the user." },
            name: { type: "string" },
            picks: {
                type: "array",
                items: {
                    type: "object",
                    required: ["part", "code", "others", "text"],
                    properties: { part: { enum: ["rows", "cols", "values"] }, code: { type: "string" }, field: { type: "string" }, agg: { type: "string" }, by: { type: "string" }, others: { type: "array", items: { type: "string" } }, text: { type: "string" } }
                },
                description: "What each part took, why (code), and the fields it could have taken instead."
            },
            uses: USES
        },
        ["ok", "findings", "view", "picks"]
    ),
    run: async (input, env) => {
        const source = await sourceData(env, input.source);
        const built = viewOfLayout(describedFor(source, env), input.layout ?? {}, { suggest: true, ...(env.locale ? { locale: env.locale } : {}) });
        const { errors, warnings } = validate(built.view, source.data, checkOptions(env));
        const findings = [...(source.notes ?? []), ...built.notes.map(noteFinding), ...viewFindings([...errors, ...warnings], built.view, source.data, env)];
        const name = `Draft: ${built.name}`;
        const view = toViewFile(normalize(built.view, source.data, viewOnly(env)).view, {
            name,
            description: `A draft suggested from the fields of ${source.name || input.source}: check what it shows before it is used.`,
            source: { id: input.source },
            ...(isEncoded(source.data) ? { data: /** @type {any} */ (source.data) } : {})
        });
        return { result: { ok: !findings.some((f) => f.severity === "error"), findings, view, name: findingText(name), picks: built.picks.map((p) => ({ ...p, text: findingText(p.text) })), uses: usesOf(built.view, source.data, env) } };
    }
});
