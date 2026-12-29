import { toViewFile, validate, withLinkFragment } from "pivotkit-core";
import { encodeViewLink } from "pivotkit-core/link";
import { defineOperation } from "./definition.js";
import { OperationError } from "./errors.js";
import { checkViewOrLayout, viewOrLayout } from "./layout.js";
import { FINDINGS, GROUP_MAX, LAYOUT, SOURCE, USES, VIEW, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, readView, sourceData, unreadable, usesOf } from "./view-input.js";

export const CREATE_LINK = defineOperation({
    name: "create_link",
    title: "Create a link to a view",
    description: "Makes a link that opens the view (or a layout: a view by field names) in the source's report page, where the person sees the data with their own rights. Works only for sources whose list_sources entry says link: true. The view is checked first; a view with errors gets no link. Where the entry names linkParams, the link carries those params (such as a customer) in the page's query string, and create_link takes no others. access narrows who may open a live link: only the person who makes it (me), every signed-in person (signedIn) or a group of the sign-in (group). It is advisory, not a data boundary: where the server offers signedIn, the link without its access part opens for every signed-in person, and each reader still sees only what their own rights allow.",
    cli: null,
    http: { method: "POST", path: "/views/link" },
    conflicts: Object.freeze({ NO_LINK: "the source has no report page or the request supplies the data" }),
    needs: ["data", "link"],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object(
        {
            source: SOURCE,
            view: VIEW,
            layout: LAYOUT,
            name: { type: "string", maxLength: 200, description: "The view's name, shown on the page." },
            access: object({ level: { type: "string", enum: ["me", "signedIn", "group"], description: "Advisory, not a data boundary: me: only you; signedIn: every person who signs in; group: the members of one of your groups. Rows stay limited to what each reader may see." }, group: { type: "string", minLength: 1, maxLength: GROUP_MAX, description: "With level group: one of your own groups, as your sign-in carries it or by its title where the operator gives one." } }, ["level"])
        },
        ["source"]
    ),
    output: object({ ok: { type: "boolean" }, url: { type: "string" }, access: object({ level: { type: "string", enum: ["me", "signedIn", "group"] }, group: { type: "string", description: "The group as your sign-in carries it, where the operator gives it no title." }, title: { type: "string", description: "The group's title, where the operator gives one." } }, ["level"]), findings: FINDINGS, uses: USES }, ["ok", "findings"]),
    run: async (input, env) => {
        checkViewOrLayout(input);
        const target = env.link ? await env.link(input.source) : null;
        if (!target) {
            throw new OperationError("NO_LINK", "this source has no report page to link to: the operator sets one (link) for it; render the report to a file instead");
        }
        const source = await sourceData(env, input.source);
        const given = viewOrLayout(input, source, env);
        const read = readView(given.view);
        if (read.failed) {
            return { result: { ok: false, findings: [unreadable(read)], uses: [] } };
        }
        const { errors, warnings } = validate(read.view, source.data, checkOptions(env));
        const findings = [...given.notes, ...viewFindings([...errors, ...warnings], read.view, source.data, env)];
        if (errors.length || given.notes.some((f) => f.severity === "error")) {
            return { result: { ok: false, findings, uses: usesOf(read.view, source.data, env) } };
        }
        let text;
        try {
            text = encodeViewLink(toViewFile(read.view, { name: input.name ?? read.name, source: { id: input.source } }, { link: true }));
        } catch {
            throw new OperationError("LIMIT_EXCEEDED", "the view is too large for a link; render it to a file instead");
        }
        return { result: { ok: true, url: withLinkFragment(target.url, target.key ?? null, text), findings, uses: usesOf(read.view, source.data, env) } };
    }
});
