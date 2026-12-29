/*
 * The host's props as the report reads them. A host may render the report on every change of its
 * state and build its objects anew each time, so `labels`, `limits`, `importLimits`, `fieldDefaults`,
 * `chartOptions` and `colorMap` are compared by value: what depends on them runs again only when they
 * change. The hooks below say once in the console what a prop holds that the report does not know.
 */

import { useEffect, useMemo, useSyncExternalStore } from "react";
import { fieldInfoOf, typesOf } from "./field-info.js";
import { hasLabels, onLabels, removedLabels, resolveLabels } from "./labels.js";
import { importLimitsOf } from "./import-limits.js";
import { stableKey } from "./prop-key.js";
import { isHostOrder } from "./view-ops.js";
import { warnOnce } from "./warn-once.js";
import { zonesStart } from "./use-zone-fold.js";

/** A host's chartOptions as a text that changes only when they do, or the object itself (a cycle). */
function optionsKey(options) {
    try {
        return JSON.stringify(options ?? null, (k, v) => (["function", "symbol", "bigint"].includes(typeof v) ? `\u0000${typeof v}` : v));
    } catch {
        return options;
    }
}

/**
 * Use no override when a host's prop cannot be written as JSON. Say so after mount, with the
 * prop's name alone. The empty key marks failure and is distinct from the JSON for null.
 * @param {import("./index.js").PivotReportProps} props
 * @param {"labels" | "fieldDefaults" | "limits" | "importLimits"} name
 */
function useJSONProp(props, name) {
    const key = stableKey(props[name], "");
    useEffect(() => {
        if (!key) {
            warnOnce(`pivotkit: ${name} is not JSON`);
        }
    }, [key, name]);
    return useMemo(() => JSON.parse(key || "null"), [key]);
}

/**
 * The same host labels in the report and its frame before the data arrives.
 * @param {import("./index.js").PivotReportProps} props
 * @param {string} locale
 */
export function useHostLabels(props, locale) {
    const customLabels = useJSONProp(props, "labels");
    // a host's labels for texts the report no longer shows: ignored, said once with what replaces them
    useEffect(() => {
        for (const [key, now] of removedLabels(customLabels)) {
            warnOnce(`pivotkit: labels.${key} is no longer shown and is ignored; set labels.${now} instead`);
        }
    }, [customLabels]);
    return useMemo(() => resolveLabels(locale, customLabels), [locale, customLabels]);
}

/** A string prop that says something, else undefined. */
const named = (value) => (typeof value === "string" && value ? value : undefined);

/**
 * The host's custom orders (fieldDefaults.order) as a lookup by field name, or undefined without any.
 * @param {string} ordersKey  the orders as JSON, [field, order][] or null
 */
function ordersOf(ordersKey) {
    const orders = /** @type {[string, unknown[]][] | null} */ (JSON.parse(ordersKey));
    if (!orders?.length) {
        return undefined;
    }
    return (/** @type {string} */ field) => orders.find(([name]) => name.toLowerCase() === field.toLowerCase())?.[1];
}

/**
 * @param {import("./index.js").PivotReportProps} props
 */
export function useHostProps(props) {
    const { locale = "en-US", fieldDefaults, chartOptions, colorMap, source } = props;
    // past its box only without a height of the host's (or when the host asks for it): a card with a
    // height keeps the report inside, its result scrolls
    const grow = props.grow === "on" || (props.grow !== "off" && props.height === undefined);
    usePropWarnings(props);
    const fieldDetails = useJSONProp(props, "fieldDefaults");
    // what the host says about its fields: display names, descriptions, links; nothing changes without it
    const info = useMemo(() => fieldInfoOf(fieldDetails), [fieldDetails]);
    // English while the language's texts are not here; texts that arrive after English stood in for
    // them (deferred-late.js) take their place
    const textsHere = useSyncExternalStore(onLabels, () => hasLabels(locale), () => hasLabels(locale));
    const baseLabels = useHostLabels(props, textsHere ? locale : "en");
    const typesKey = JSON.stringify(typesOf(fieldDefaults));
    const hostLimits = useJSONProp(props, "limits") ?? undefined;
    // a loaded file's limits: the host's `importLimits` over its `limits`, key by key, so a host that
    // keeps uploads small does not cap its own data; without importLimits the very object of hostLimits,
    // so showing a file or the host's data again does not re-run what depends on the limits
    const importLimits = useJSONProp(props, "importLimits");
    const fileLimits = useMemo(() => /** @type {object | undefined} */ (importLimitsOf(hostLimits, importLimits)), [hostLimits, importLimits]);
    // the host's custom orders (fieldDefaults.order), compared by value: every view shown sorts by them
    const ordersKey = stableKey(
        fieldDefaults && typeof fieldDefaults === "object"
            ? Object.entries(fieldDefaults).filter(([, d]) => d && isHostOrder(d.order)).map(([field, d]) => [field, d.order])
            : []
    );
    const orderOf = useMemo(() => ordersOf(ordersKey), [ordersKey]);
    // the host's chartOptions and colorMap, compared by value (a function or another value JSON cannot
    // hold counts as its kind); the chart checks them (chart-options.js, loaded with ECharts) before it draws
    const chartHostKey = optionsKey([chartOptions, colorMap]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const [stableChartOptions, stableColorMap] = useMemo(() => [chartOptions, colorMap], [chartHostKey]);
    return {
        grow,
        // the data the view is made for (the host's source), for the view files and the check before a load
        hostSourceId: named(source?.id),
        hostSourceName: named(source?.name),
        plugins: Array.isArray(props.plugins) ? props.plugins : [],
        info,
        baseLabels,
        typesKey,
        hostLimits,
        fileLimits,
        orderOf,
        chartOptions: stableChartOptions,
        colorMap: stableColorMap
    };
}

/**
 * Says once in the console what of `fieldList` and `zones` the report ignores.
 * @param {import("./index.js").PivotReportProps} props
 */
function usePropWarnings({ fieldList, zones }) {
    useEffect(() => {
        if (fieldList !== undefined && fieldList !== "open" && fieldList !== "collapsed") {
            warnOnce(`pivotkit: fieldList ${JSON.stringify(String(fieldList)).slice(0, 40)} is neither "open" nor "collapsed"; the user's choice decides`);
        }
    }, [fieldList]);
    useEffect(() => {
        if (zones !== undefined && zonesStart(zones) === null) {
            warnOnce(`pivotkit: zones ${JSON.stringify(String(zones)).slice(0, 40)} is neither "open" nor "folded"; the report's height decides`);
        }
    }, [zones]);
}
