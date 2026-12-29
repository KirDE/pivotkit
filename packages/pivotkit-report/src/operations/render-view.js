// render_view turns a checked view or layout into a file and, on request, text for a reader.
import { viewFileFields, withoutExtension, withoutOwnExtension } from "pivotkit-core";
import { countShownZeros } from "pivotkit-core/internal";
import { toCsv, toJson } from "pivotkit-core/export";
import { RENDER_FORMATS, VIEW_READ, render } from "../render.js";
import { defineOperation } from "./definition.js";
import { OperationError } from "./errors.js";
import { checkViewOrLayout, viewOrLayout } from "./layout.js";
import { FINDINGS, FORMATS, INLINE_INPUT, LAYOUT, LOCALE, NUMBERS, SOURCE, USES, VIEW, object } from "./schemas.js";
import { viewFindings } from "./view-findings.js";
import { checkOptions, isEncoded, readView, sourceData } from "./view-input.js";

/**
 * render_view's text for a reader (input.inline), from the rendered grid: the csv without a byte
 * order mark, or the json on one line, with `zeros`, the values "shown" writes as 0 though they are
 * not 0; none for another format or over `maxCells` cells.
 * @param {import("pivotkit-core").Grid} grid
 * @param {string} format
 * @param {{ inline: { numbers?: "full" | "shown", maxCells?: number }, flatHeader?: boolean }} input
 * @param {Partial<import("pivotkit-core").Limits>} [limits]
 * @returns {{ inline?: { text: string, zeros: number } }}
 */
export function inlineOf(grid, format, input, limits) {
    const numbers = input.inline.numbers ?? "shown";
    if ((format !== "csv" && format !== "json") || grid.bodyRows.length * grid.columnCount > (input.inline.maxCells ?? Infinity)) {
        return {};
    }
    const text = format === "json" ? toJson(grid, { numbers, space: 0, limits }) : toCsv(grid, { numbers, flatHeader: input.flatHeader === true, limits });
    return { inline: { text, zeros: numbers === "shown" ? countShownZeros(grid) : 0 } };
}

/** The CLI needs the file's count alone. An inline answer can ask for different precision. */
function textDetails(grid, format, numbers, input, env) {
    const details = input.inline ? inlineOf(grid, format, input, env.limits) : {};
    if (!env.countShownZeros || numbers !== "shown" || (format !== "csv" && format !== "json")) {
        return details;
    }
    const shownZeros = details.inline && input.inline.numbers !== "full" ? details.inline.zeros : countShownZeros(grid);
    return { ...details, shownZeros };
}

/**
 * A caller's locale as Intl writes it; INVALID_INPUT for one that is no language tag, or one this
 * runtime has no number format for (Intl would fall back to the machine's locale).
 * @param {string} locale
 */
function localeOf(locale) {
    try {
        const [canonical] = Intl.getCanonicalLocales(locale);
        if (canonical && /-u(?:-[a-z0-9]{2,8})*-nu(?:-|$)/i.test(canonical)) {
            throw new OperationError("INVALID_INPUT", "locale may not choose a numbering system (-u-nu-): csv and json write Latin digits; leave it out");
        }
        if (canonical && Intl.NumberFormat.supportedLocalesOf(canonical).length) {
            return canonical;
        }
    } catch (e) {
        if (e instanceof OperationError) {
            throw e;
        }
        // no language tag
    }
    throw new OperationError("INVALID_INPUT", "locale is no language tag this server knows; give one such as de-DE or en-US");
}

/**
 * The data's name for a report's file: a file's without its extension, a source's own as it is.
 * @param {import("../operations.js").SourceData} source
 */
const dataFileName = (source) => {
    const name = String(source.name ?? "");
    return (source.nameIsFile ? withoutExtension(name) : name) || "report";
};

/**
 * The front end can override the render options. Only this package supplies the view already read.
 * @param {Record<string, any>} input
 * @param {import("../operations.js").OperationEnv} env
 * @param {import("../operations.js").SourceData} source
 * @param {{ format: import("../render.js").RenderOptions["format"], template?: string, read: import("pivotkit-core").ViewFileRead }} options
 */
function renderOptions(input, env, source, { format, template, read }) {
    const extra = env.renderOptions ?? {};
    // VIEW_READ is this package's own key, not one of a host's RenderOptions
    return /** @type {import("../render.js").RenderOptions} */ ({
        format,
        strict: true,
        source: source.name,
        ...(env.limits ? { limits: env.limits } : {}),
        ...(env.locale ? { locale: env.locale } : {}),
        ...(env.timeZone ? { timeZone: env.timeZone } : {}),
        ...(env.now !== undefined ? { now: env.now } : {}),
        ...(env.echarts && (format === "svg" || format === "html") ? { echarts: env.echarts } : {}),
        ...(template !== undefined ? { template } : {}),
        ...(input.title !== undefined ? { title: input.title } : {}),
        ...(input.chart ? { chart: input.chart === "auto" ? "auto" : input.chart === "on" } : {}),
        ...(typeof source.asOf === "string" ? { dataAsOf: source.asOf } : {}),
        ...(input.numbers ? { numbers: input.numbers } : {}),
        ...(input.flatHeader !== undefined ? { flatHeader: input.flatHeader } : {}),
        itemHints: checkOptions(env).itemHints,
        ...extra,
        [VIEW_READ]: read
    });
}

export const RENDER_VIEW = defineOperation({
    name: "render_view",
    title: "Render a view",
    description: "Runs a view (or a layout: a view by field names) over a source and makes the report: xlsx (Excel, the default; the table, no chart), html (a printable report, with the chart when the view shows it), csv, json or svg (the chart). The file goes to the user (a path or a link); the result says what was made and any findings. A source with required params needs them in every call (params).",
    cli: "render",
    http: { method: "POST", path: "/views/render" },
    conflicts: Object.freeze({ NO_OUTPUT: "the server cannot save the report file" }),
    needs: ["data"],
    annotations: { readOnly: false, idempotent: false, writesFile: true },
    input: object(
        {
            source: SOURCE,
            view: VIEW,
            layout: LAYOUT,
            format: { enum: FORMATS, default: "xlsx", description: "xlsx for Excel, html for a report to read or print, csv, json, svg for the chart." },
            title: { type: "string", maxLength: 200, description: "The report's title (default the view's name)." },
            chart: { enum: ["auto", "on", "off"], description: "html: the chart above the table (auto: when the view shows the chart)." },
            name: { type: "string", maxLength: 80, description: "The file's name (default from the title); an extension of the chosen format is left out, so it is not added twice." },
            locale: LOCALE,
            numbers: NUMBERS,
            flatHeader: { type: "boolean", description: 'csv: one header row instead of one per column field; each column says its labels joined with " / " (without the value\'s name when the view has one value).' },
            inline: INLINE_INPUT
        },
        ["source"]
    ),
    output: object(
        {
            ok: { type: "boolean" },
            findings: FINDINGS,
            uses: USES,
            view: { type: "object", description: "With a layout: the view it made (normalized), to save or change." },
            format: { enum: FORMATS },
            mediaType: { type: "string" },
            summary: { type: ["object", "null"], properties: { rows: { type: "integer" }, columns: { type: "integer" }, sourceRows: { type: "integer" }, keptRows: { type: "integer" }, truncated: { type: "boolean" } } }
        },
        ["ok", "findings", "format"]
    ),
    run: async (input, env) => {
        const format = input.format ?? "xlsx";
        if (!Object.hasOwn(RENDER_FORMATS, format)) {
            throw new OperationError("INVALID_INPUT", `format is one of ${FORMATS.join(", ")}`);
        }
        checkViewOrLayout(input);
        // the caller's locale stands in for the front end's: for a view or layout that names none
        env = input.locale === undefined ? env : { ...env, locale: localeOf(input.locale) };
        const source = await sourceData(env, input.source);
        if (!isEncoded(source.data)) {
            throw new OperationError("INVALID_INPUT", "rendering needs the data, not only its fields");
        }
        const given = viewOrLayout(input, source, env);
        const read = readView(given.view);
        const template = env.template ? await env.template(input.source) : undefined;
        const options = renderOptions(input, env, source, { format, template, read });
        const result = await render(given.view, source.data, options);
        const findings = [...(source.notes ?? []), ...given.notes, ...viewFindings(result.issues, read.failed ? null : read.view, source.data, env)];
        const kind = RENDER_FORMATS[format];
        // Keep the count for a download. Its formatting in the finding is for a person.
        const cellsCut = result.issues.find((issue) => issue.code === "cellsCut")?.params?.value;
        // the file's name: the one asked for, else the title, the view's name, the data's name
        const name = input.name ?? input.title ?? (read.name || dataFileName(source));
        return {
            result: { ok: result.ok && !given.notes.some((f) => f.severity === "error"), findings, uses: result.view ? viewFileFields(result.view) : [], ...(given.fromLayout && result.view ? { view: result.view } : {}), format, mediaType: kind.mediaType, summary: result.summary },
            ...(result.body ? { file: { bytes: result.body, mediaType: kind.mediaType, extension: kind.extension, name: withoutOwnExtension(name, kind.extension) } } : {}),
            ...(cellsCut ? { cellsCut: Number(cellsCut) } : {}),
            ...(result.body && result.grid ? textDetails(result.grid, result.format, options.numbers, input, env) : {})
        };
    }
});
