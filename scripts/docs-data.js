// Fetches the five real data sets of the playground once and writes their snapshots to
// examples/playground/data/ (weather.json, countries.json, earthquakes.json, nobel.json,
// endoflife.json) and the facts for their labels. The requests and the mapping from response to
// rows are in examples/playground/data/sources.js.
//
//   npm run docs:data                        all five
//   npm run docs:data -- weather             one or more by name
//   node scripts/docs-data.js --labels-only  rebuild the labels from disk without a request
//
// The snapshots are data, not code: the playground and the browser tests read them and never call
// the APIs. Sources, licences and attribution are in examples/playground/data/SOURCES.md.
import { readFile, writeFile } from "node:fs/promises";
import { isMain } from "./is-main.js";
import {
    COUNTRIES, USER_AGENT, WEATHER, countriesUrl, countryRows, earthquakeRows, earthquakesUrl, endoflifeRows, endoflifeUrl,
    indicatorUrl, nobelRows, nobelUrl, pack, unpack, weatherRows, weatherUrl
} from "../examples/playground/data/sources.js";

const out = new URL("../examples/playground/data/", import.meta.url);
const later = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function get(url) {
    for (let attempt = 1; ; attempt++) {
        let response;
        try {
            // a connection or a body that hangs ends after a minute, as one that times out
            response = await fetch(url, { headers: { "User-Agent": USER_AGENT, Accept: "application/json" }, signal: AbortSignal.timeout(60_000) });
            if (response.ok) return await response.json();
        } catch (error) {
            // a connection that timed out or failed, or a body cut off: try again, three times at most
            if (attempt >= 3) throw error;
            await later(10_000 * attempt);
            continue;
        }
        // 429 or a passing 5xx: wait and try again, three times at most
        if (attempt >= 3 || (response.status !== 429 && response.status < 500)) throw new Error(`${response.status} ${response.statusText}: ${url}`);
        await later(30_000 * attempt);
    }
}

const JOBS = {
    async weather() {
        const rows = [];
        for (const city of WEATHER.cities) {
            rows.push(...weatherRows(city, await get(weatherUrl(city))));
            // three years of one city count as about 80 calls of the free tier's 600 per minute
            await later(10_000);
        }
        return rows;
    },
    async countries() {
        const indicators = {};
        for (const [field, id] of Object.entries(COUNTRIES.indicators)) {
            indicators[field] = await get(indicatorUrl(id));
            await later(1000);
        }
        return countryRows(await get(countriesUrl), indicators);
    },
    async earthquakes() {
        return earthquakeRows(await get(earthquakesUrl()));
    },
    async nobel() {
        const laureates = [];
        for (let offset = 0, count = Infinity; offset < count; ) {
            const page = await get(nobelUrl(offset));
            laureates.push(...page.laureates);
            count = page.meta.count;
            offset += page.laureates.length;
            if (!page.laureates.length) break;
            await later(1000);
        }
        return nobelRows(laureates);
    },
    async endoflife() {
        // one request: every product with every release cycle
        return endoflifeRows(await get(endoflifeUrl));
    }
};

/** Endpoints of a column of numbers or ISO dates, in any row order. */
function range(rows, field) {
    let start = rows[0][field];
    let end = start;
    for (const row of rows) {
        if (row[field] < start) start = row[field];
        if (row[field] > end) end = row[field];
    }
    return { start, end };
}

function years({ start, end }) {
    const first = String(start).slice(0, 4);
    const last = String(end).slice(0, 4);
    return first === last ? first : `${first}-${last}`;
}

/** What the data picker needs before the first snapshot loads. */
export function snapshotFacts({ weather, countries, earthquakes, nobel, endoflife }) {
    const dates = range(weather, "Date");
    const cities = new Set(weather.map((r) => r.City)).size;
    const products = new Set(endoflife.map((r) => r.Product)).size;
    return {
        weather: { cities: cities === 1 ? "1 city" : `${cities} cities`, ...dates, years: years(dates) },
        countries: { years: years(range(countries, "Year")) },
        earthquakes: { minMagnitude: range(earthquakes, "Magnitude").start, years: years(range(earthquakes, "Time")) },
        nobel: { years: years(range(nobel, "Year")) },
        endoflife: { products: products === 1 ? "1 product" : `${products} products` }
    };
}

async function fetchSnapshot(name) {
    if (!Object.hasOwn(JOBS, name)) throw new Error(`unknown data set "${name}"; known: ${Object.keys(JOBS).join(", ")}`);
    const rows = await JOBS[name]();
    if (!rows.length) throw new Error(`${name}: no rows, keeping the previous snapshot`);
    // one row per line: small diffs when a snapshot is fetched again
    const { columns, dicts, rows: packed } = pack(rows);
    const text = `{"fetched":${JSON.stringify(new Date().toISOString().slice(0, 10))},"columns":${JSON.stringify(columns)},"dicts":${JSON.stringify(dicts)},"rows":[\n${packed.map((r) => JSON.stringify(r)).join(",\n")}\n]}\n`;
    await writeFile(new URL(`${name}.json`, out), text);
    console.log(`${name}.json: ${rows.length} rows, ${(text.length / 1024).toFixed(0)} KiB`);
}

if (isMain(import.meta.url)) {
    const args = process.argv.slice(2);
    const labelsOnly = args.length === 1 && args[0] === "--labels-only";
    const names = args.length ? args : Object.keys(JOBS);
    if (!labelsOnly) for (const name of names) await fetchSnapshot(name);
    // Read all five from disk even after a partial refresh. Only this small index loads with the page.
    const data = {};
    for (const name of Object.keys(JOBS)) data[name] = unpack(JSON.parse(await readFile(new URL(`${name}.json`, out), "utf8")));
    const facts = JSON.stringify(snapshotFacts(data), null, 4);
    await writeFile(new URL("labels.js", out), `// Generated from the snapshots by node scripts/docs-data.js --labels-only.\nexport const FACTS = ${facts};\n`);
}
