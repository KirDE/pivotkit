import { describeView } from "pivotkit-core";
import { defineOperation } from "./definition.js";
import { findingText } from "./findings.js";
import { DESCRIBED_VIEW, FINDINGS, SOURCE, USES, VIEW, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, fileNotes, readView, sourceData, unreadable, usesOf } from "./view-input.js";

export const DESCRIBE_VIEW = defineOperation({
    name: "describe_view",
    title: "Describe a view",
    description: "Says in plain parts what a view shows and filters (rows, columns, values, filters in words), with the same findings as validate_view. Optional: use it to explain a view to the user.",
    cli: "describe",
    http: { method: "POST", path: "/views/describe" },
    needs: ["data"],
    annotations: { readOnly: true, idempotent: true, writesFile: false },
    input: object({ source: SOURCE, view: VIEW }, ["source", "view"]),
    output: object({ valid: { type: "boolean" }, name: { type: "string" }, description: DESCRIBED_VIEW, findings: FINDINGS, uses: USES }, ["valid", "findings"]),
    run: async (input, env) => {
        const read = readView(input.view);
        const source = await sourceData(env, input.source);
        if (read.failed) {
            return { result: { valid: false, findings: [...(source.notes ?? []), unreadable(read)], uses: [] } };
        }
        const described = describeView(read.view, source.data, checkOptions(env));
        // its errors and warnings are the findings
        const { errors, warnings, ...parts } = described;
        const valid = described.valid;
        return {
            result: { valid, name: findingText(read.name), description: { ...parts, text: findingText(described.text) }, findings: [...(source.notes ?? []), ...fileNotes(read), ...viewFindings([...errors, ...warnings], read.view, source.data, env)], uses: usesOf(read.view, source.data, env) }
        };
    }
});
