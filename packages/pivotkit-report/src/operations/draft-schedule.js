import { toViewFile, validate, withoutOwnExtension } from "pivotkit-core";
import { defineOperation } from "./definition.js";
import { OperationError } from "./errors.js";
import { findingText } from "./findings.js";
import { checkViewOrLayout, viewOrLayout } from "./layout.js";
import { FINDINGS, FORMATS, LAYOUT, SOURCE, USES, VIEW, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, readView, sourceData, unreadable, usesOf } from "./view-input.js";

export const DRAFT_SCHEDULE = defineOperation({
    name: "draft_schedule",
    title: "Draft a schedule",
    description: "Writes a draft for a report that runs on a schedule (when, which formats, to whom by name) from a view or a layout. It runs nothing and sends nothing: a person approves the draft in the host. Recipients are names the host knows, never addresses.",
    cli: null,
    http: { method: "POST", path: "/schedules/draft" },
    conflicts: Object.freeze({ NOT_SCHEDULABLE: "The source cannot be scheduled", NO_OUTPUT: "The server cannot save the schedule draft" }),
    needs: ["data", "sources"],
    annotations: { readOnly: false, idempotent: false, writesFile: true },
    input: object(
        {
            source: SOURCE,
            view: VIEW,
            layout: LAYOUT,
            name: { type: "string", minLength: 1, maxLength: 200 },
            formats: { type: "array", minItems: 1, maxItems: FORMATS.length, uniqueItems: true, items: { enum: FORMATS } },
            every: object(
                {
                    unit: { enum: ["day", "week", "month"] },
                    at: { type: "string", pattern: "^([01][0-9]|2[0-3]):[0-5][0-9]$", description: "HH:MM, 24 hours" },
                    weekday: { enum: ["mon", "tue", "wed", "thu", "fri", "sat", "sun"], description: "week: the day" },
                    day: { type: "integer", minimum: 1, maximum: 28, description: "month: the day of the month" },
                    timeZone: { type: "string", maxLength: 64, description: "IANA time zone, e.g. Europe/Berlin (default UTC)" }
                },
                ["unit", "at"]
            ),
            recipients: { type: "array", minItems: 1, maxItems: 20, items: { type: "string", minLength: 1, maxLength: 100 }, description: "Names of people or groups the host knows; never addresses." },
            note: { type: "string", maxLength: 1000 }
        },
        ["source", "name", "formats", "every", "recipients"]
    ),
    output: object({ ok: { type: "boolean" }, findings: FINDINGS, uses: USES, draft: { type: ["object", "null"] } }, ["ok", "findings", "draft"]),
    run: async (input, env) => {
        checkViewOrLayout(input);
        const source = await sourceData(env, input.source);
        if (source.schedulable === false) {
            throw new OperationError("NOT_SCHEDULABLE", "a schedule cannot run over a file handed in; ask the operator to add it as a source");
        }
        const given = viewOrLayout(input, source, env);
        const read = readView(given.view);
        if (read.failed) {
            return { result: { ok: false, findings: [unreadable(read)], uses: [], draft: null } };
        }
        for (const name of input.recipients) {
            if (/[@:/\\]/.test(name) || /^\s|\s$/.test(name)) {
                throw new OperationError("INVALID_INPUT", "recipients are names the host knows (a person or a group), not addresses or links");
            }
        }
        const zone = input.every.timeZone ?? "UTC";
        try {
            new Intl.DateTimeFormat("en-US", { timeZone: zone });
        } catch {
            throw new OperationError("INVALID_INPUT", "every.timeZone is not a time zone such as UTC or Europe/Berlin");
        }
        if ((input.every.unit === "week") !== (input.every.weekday !== undefined) || (input.every.unit === "month") !== (input.every.day !== undefined)) {
            throw new OperationError("INVALID_INPUT", "every: a week needs weekday, a month needs day, a day neither");
        }
        const { errors, warnings } = validate(read.view, source.data, checkOptions(env));
        const findings = [...given.notes, ...viewFindings([...errors, ...warnings], read.view, source.data, env)];
        if (errors.length || given.notes.some((f) => f.severity === "error")) {
            return { result: { ok: false, findings, uses: usesOf(read.view, source.data, env), draft: null } };
        }
        const draft = {
            format: "pivotkit-report-draft",
            version: 0,
            status: "draft",
            name: findingText(input.name),
            source: { id: input.source },
            view: toViewFile(read.view, { name: input.name, source: { id: input.source } }, { link: true }),
            outputs: input.formats.map((f) => ({ format: f })),
            deliver: { to: input.recipients.map(findingText) },
            schedule: { every: input.every.unit, at: input.every.at, ...(input.every.weekday ? { weekday: input.every.weekday } : {}), ...(input.every.day ? { day: input.every.day } : {}), timeZone: zone },
            ...(input.note ? { note: findingText(input.note) } : {}),
            created: new Date(env.now ?? Date.now()).toISOString()
        };
        return {
            result: { ok: true, findings, uses: usesOf(read.view, source.data, env), draft },
            file: { bytes: new TextEncoder().encode(`${JSON.stringify(draft, null, 2)}\n`), mediaType: "application/json", extension: "report.json", name: withoutOwnExtension(input.name, "report.json") }
        };
    }
});
