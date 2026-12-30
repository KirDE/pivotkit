// Render the hook with a kept history, as when a report mounts again. The earlier report supplies
// the snapshot and the normalised view so the test needs no knowledge of the history's schema key.
import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { encode } from "pivotkit-core";
import { useViewHistory } from "../src/use-view-history.js";
import { record } from "../src/view-history.js";

function KeptHistory({ data, dataKey }) {
    const previous = useViewHistory({ encoded: encode([{ Region: "North", Units: 3 }]) });
    const initial = record(previous.snapshot(), previous.keyOf({ rows: ["Region"] }), "Region added");
    const { view, canUndo } = useViewHistory({ encoded: encode(data), initial, dataKey });
    return `${view.rows.join(", ") || "empty"}, ${canUndo ? "Undo" : "no Undo"}`;
}

const restored = (data, dataKey) => renderToStaticMarkup(React.createElement(KeptHistory, { data, dataKey }));

test("new rows with the same fields keep Undo, a different field name or type starts a fresh history", () => {
    assert.equal(restored([{ Region: "East", Units: 8 }, { Region: "West", Units: 9 }]), "Region, Undo");
    // Even an unused field belongs to the schema. The current view still fits.
    assert.equal(restored([{ Region: "North", Count: 3 }]), "Region, no Undo");
    assert.equal(restored([{ Region: "North", Units: "boxes" }]), "Region, no Undo");
    // A field the view used is gone. The view is normalised for the new data.
    assert.equal(restored([{ Country: "Italy", Units: 3 }]), "empty, no Undo");
});

test("a different data set starts a fresh history even with the same fields", () => {
    assert.equal(restored([{ Region: "North", Units: 3 }], 1), "Region, no Undo");
});
