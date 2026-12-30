import React, { useEffect } from "react";
import { dataExportFor } from "./export-scope.js";
import { exportTopics } from "./export-topics.js";
import { LevelMenu, runChoice } from "./level-menu.jsx";

/**
 * The Export menu in levels (topics in export-topics.js): downloads, copies and, when the host turns it
 * on (exportData), the source data, apart from the table's exports so the two are not taken for each
 * other. The export module loads when the menu opens, so a copy happens right in
 * the click; so does a print (the print frame is made ready when the menu opens, the report's modules
 * load when Print is pointed at or focused: use-export.js).
 * `dataExport`: the host's exportData with the data shown, read by export-scope.js (#259), and its
 * unchangedCsv.
 * @param {{ labels: import("./labels.js").UiLabels, onExport: (kind: string) => void, chartState: "ready" | "loading" | "failed" | null, display: string, empty?: boolean,
 *   dataExport?: { exportData: unknown, unchangedCsv?: boolean, encoded: import("pivotkit-core").Encoded | null }, prepare: (what: "menu" | "print") => (() => void) | undefined, close: () => void }} props
 */
export function ExportPanel({ labels, onExport, chartState, display, empty = false, dataExport, prepare, close }) {
    useEffect(() => prepare("menu"), [prepare]);
    const topics = exportTopics({
        labels,
        chartState,
        display,
        empty,
        source: dataExport ? dataExportFor(dataExport.exportData, dataExport.encoded).source : false,
        // no rows: the source data are off; a field placed would not turn them on (#585)
        noRows: (dataExport?.encoded?.length ?? 0) === 0,
        unchangedCsv: dataExport?.unchangedCsv,
        run: onExport,
        onPrintIntent: () => prepare("print")
    });
    return <LevelMenu name={labels.exportLabel} labels={labels} topics={topics} close={close} onPick={runChoice(close)} panel={() => null} />;
}
