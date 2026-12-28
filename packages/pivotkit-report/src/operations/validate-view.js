import { normalize, validate } from "pivotkit-core";
import { defineOperation } from "./definition.js";
import { checkViewOrLayout, viewOrLayout } from "./layout.js";
import { FINDINGS, LAYOUT, SOURCE, USES, VIEW, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, fileNotes, readView, sourceData, unreadable, usesOf, viewOnly } from "./view-input.js";

export const VALIDATE_VIEW = defineOperation({
    name: "validate_view",
    title: "Validate a view",
    description: 'Checks a view (or a layout: a view by field names) against a source: errors and warnings with where they are and, for a misspelt name, the name meant ("suggestion"). Fix every error before render_view.',
    cli: "validate",
    http: { method: "POST", path: "/views/validate" },
    needs: ["data"],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object({ source: SOURCE, view: VIEW, layout: LAYOUT }, ["source"]),
    output: object({ valid: { type: "boolean" }, findings: FINDINGS, uses: USES, view: { type: "object", description: "With a layout: the view it makes (normalized)." } }, ["valid", "findings"]),
    run: async (input, env) => {
        checkViewOrLayout(input);
        const source = await sourceData(env, input.source);
        const given = viewOrLayout(input, source, env);
        const read = readView(given.view);
        if (read.failed) {
            return { result: { valid: false, findings: [...(source.notes ?? []), unreadable(read)], uses: [] } };
        }
        const { errors, warnings } = validate(read.view, source.data, checkOptions(env));
        const findings = [...(source.notes ?? []), ...given.notes, ...fileNotes(read), ...viewFindings([...errors, ...warnings], read.view, source.data, env)];
        const valid = !findings.some((f) => f.severity === "error");
        return { result: { valid, findings, uses: usesOf(read.view, source.data, env), ...(given.fromLayout ? { view: normalize(read.view, source.data, viewOnly(env)).view } : {}) } };
    }
});
