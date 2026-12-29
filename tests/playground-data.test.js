// The playground lists all five data sets before loading any rows. Its small label index must
// follow the committed snapshots, including when only one is fetched again (#836).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { encode, normalize } from "pivotkit-core";
import { FACTS } from "../examples/playground/data/labels.js";
import { unpack } from "../examples/playground/data/sources.js";
import { DATASETS, REAL } from "../examples/playground/src/data.js";
import { snapshotFacts } from "../scripts/docs-data.js";

function snapshotRows(name) {
    return unpack(JSON.parse(readFileSync(new URL(`../examples/playground/data/${name}.json`, import.meta.url), "utf8")));
}

test("each playground preset fits the fields of its data set", () => {
    for (const [name, set] of Object.entries(DATASETS)) {
        const data = encode(set.make ? set.make(2000) : snapshotRows(name));
        for (const preset of set.presets) {
            assert.deepEqual(normalize(preset.view, data).issues, [], `${name}: ${preset.name}`);
        }
    }
});

test("the data set labels name the years, cities and products in the snapshots", () => {
    const data = {};
    for (const name of Object.keys(REAL)) data[name] = snapshotRows(name);
    const facts = snapshotFacts(data);
    assert.deepEqual(FACTS, facts, "run node scripts/docs-data.js --labels-only");
    assert.deepEqual(Object.fromEntries(Object.entries(REAL).map(([name, set]) => [name, set.label])), {
        weather: `Weather of ${facts.weather.cities}, ${facts.weather.years}`,
        countries: `Countries: population, GDP, CO2, ${facts.countries.years}`,
        earthquakes: `Earthquakes of magnitude ${facts.earthquakes.minMagnitude}+, ${facts.earthquakes.years}`,
        nobel: `Nobel Prize laureates, ${facts.nobel.years}`,
        endoflife: `Software end of life, ${facts.endoflife.products}`
    });
});

test("a fresh snapshot may span a different year range or repeat a city or product", () => {
    const facts = snapshotFacts({
        weather: [{ City: "A", Date: "2030-12-01" }, { City: "A", Date: "2030-01-01" }],
        countries: [{ Year: 2011 }, { Year: 2013 }, { Year: 2009 }],
        earthquakes: [{ Magnitude: 6, Time: "2030-02-01T00:00:00Z" }, { Magnitude: 5, Time: "2029-12-31T23:59:59Z" }],
        nobel: [{ Year: 2028 }],
        endoflife: [{ Product: "A" }, { Product: "A" }]
    });
    assert.deepEqual(facts.weather, { cities: "1 city", start: "2030-01-01", end: "2030-12-01", years: "2030" });
    assert.equal(facts.countries.years, "2009-2013");
    assert.deepEqual(facts.earthquakes, { minMagnitude: 5, years: "2029-2030" });
    assert.equal(facts.nobel.years, "2028");
    assert.equal(facts.endoflife.products, "1 product");
});
