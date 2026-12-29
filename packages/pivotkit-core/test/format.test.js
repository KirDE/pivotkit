import { test } from "node:test";
import assert from "node:assert/strict";
import { CATALOG, computePivot, encode, formatter, isFormat, toGrid } from "../src/index.js";
import { parseFormat } from "../src/format.js";

test("known formats with locale", () => {
    const en = { locale: "en-US" };
    assert.equal(formatter("number:2", en)(1234.5), "1,234.50");
    assert.equal(formatter("number:2", { locale: "de-DE" })(1234.5), "1.234,50");
    assert.equal(formatter("integer", en)(1234.5), "1,235");
    assert.equal(formatter("percent:0", en)(0.256), "26%");
    assert.equal(formatter("percent100", en)(25), "25%");
    assert.equal(formatter("bytes", en)(1536), "1.5 KB");
    assert.equal(formatter("duration:min", en)(125), "2 h 5 min");
    assert.equal(formatter("date", en)(Date.UTC(2026, 2, 4)), "Mar 4, 2026");
    assert.equal(formatter("text")(null), "");
    assert.match(formatter("currency:usd", en)(5), /\$5\.00/);
});

test("a blank or text value prints as it is in every number format, never NaN", () => {
    for (const name of ["number", "integer", "currency", "percent", "percent100", "compact"]) {
        const f = formatter(name, { locale: "en-US" });
        assert.deepEqual([f(null), f(undefined), f("n/a")], ["", "", "n/a"], name);
    }
});

test("format names are a fixed grammar; anything else is refused", () => {
    for (const bad of ["number:abc", "currency:EURO", "duration:week", "x", "number;[Red]", "", null, 5, { name: "number" }, "number:123"]) {
        assert.equal(isFormat(bad), false, String(bad));
    }
    assert.deepEqual(parseFormat(" Currency:EUR "), { name: "currency", arg: "eur", decimals: undefined });
    // an unknown format falls back to locale numbers
    assert.equal(formatter("bogus", { locale: "en-US" })(1.234), "1.23");
});

test("values that round to zero show no minus sign", () => {
    const en = { locale: "en-US" };
    assert.equal(formatter("number", en)(-0.001), "0");
    assert.equal(formatter("number", en)(-0), "0");
    assert.equal(formatter("percent", en)(-0.0001), "0%");
    assert.equal(formatter("bytes", en)(-0.2), "0 B");
    assert.equal(formatter("number", en)(-1.5), "-1.5");
});

test("bytes keep the minus with non-Latin digits unless the value rounds to zero", () => {
    const bytes = formatter("bytes", { locale: "en-US-u-nu-fullwide" });
    assert.equal(bytes(-1536), "-１.５ KB");
    assert.equal(bytes(1536), "１.５ KB");
    assert.equal(bytes(-0.5), "-１ B");
    assert.equal(bytes(-0.49), "０ B");
    assert.equal(bytes(-0), "０ B");
});

test("explicit decimals are exact for number, percent and percent100; up to 20", () => {
    const en = { locale: "en-US" };
    assert.equal(formatter("percent:2", en)(0.25), "25.00%");
    assert.equal(formatter("percent", en)(0.25), "25%");
    assert.equal(formatter("percent100:1", en)(25), "25.0%");
    assert.equal(isFormat("number:20"), true);
    assert.equal(isFormat("number:21"), false);
});

test("the automatic format has the same decimals in a whole value column", () => {
    const texts = (rows, agg) => toGrid(computePivot(encode(rows), { rows: ["k"], values: [{ field: "v", agg }], totals: { grandTotalRow: false } })).rows.slice(1).map((r) => r[1].text);
    assert.deepEqual(texts([{ k: "a", v: 3 }, { k: "b", v: 1.5 }, { k: "c", v: 2.25 }], "sum"), ["3.00", "1.50", "2.25"]);
    assert.deepEqual(texts([{ k: "a", v: 3 }, { k: "b", v: 1.5 }], "max"), ["3.0", "1.5"]);
    assert.deepEqual(texts([{ k: "a", v: 3 }, { k: "b", v: 12 }], "sum"), ["3", "12"], "whole numbers stay whole");
    assert.deepEqual(texts([{ k: "a", v: 3 }, { k: "a", v: 4 }, { k: "b", v: 12 }], "average"), ["3.50", "12.00"]);
});

test("the public list names the formats the parser accepts", () => {
    const formats = ["number", "integer", "currency", "percent", "percent100", "compact", "bytes", "duration", "date", "datetime", "time", "text"];
    assert.deepEqual(CATALOG.formats, formats);
    for (const name of formats) {
        assert.deepEqual(parseFormat(name), { name, arg: undefined, decimals: undefined });
    }
    for (const bad of ["not-a-number", "text:1", "integer:0", "currency:ZZZ", "number:01a", "percent:a1", "percent100:001"]) {
        assert.equal(parseFormat(bad), null, bad);
    }
    assert.throws(() => formatter("text", 3), { code: "INVALID_OPTION", message: /formatter/ });
});

test("bytes change unit at 1024, stop at PB and keep the sign of a negative amount", () => {
    const bytes = formatter("bytes", { locale: "en-US" });
    assert.equal(bytes(1023), "1,023 B");
    assert.equal(bytes(-1024), "-1 KB");
    assert.equal(bytes(1024 ** 2), "1 MB");
    assert.equal(bytes(1024 ** 3), "1 GB");
    assert.equal(bytes(1024 ** 4), "1 TB");
    assert.equal(bytes(1024 ** 5), "1 PB");
    assert.equal(bytes(1024 ** 6), "1,024 PB");
    assert.equal(bytes(Infinity), "");
});

test("durations round fractions of a second and show at most two successive units", () => {
    const seconds = formatter("duration", { locale: "en-US" });
    assert.equal(seconds(-0.049), "0 s");
    assert.equal(seconds(-0.05), "-0.1 s");
    assert.equal(seconds(0.05), "0.1 s");
    assert.equal(seconds(60), "1 min");
    assert.equal(seconds(-61), "-1 min 1 s");
    assert.equal(seconds(3600), "1 h");
    assert.equal(seconds(86400 + 3661), "1 d 1 h");
    assert.equal(seconds(NaN), "");
    assert.equal(formatter("duration:ms", { locale: "de-DE" })(1500), "1,5 s");
});

test("compact, text and empty values keep their own representation", () => {
    const en = { locale: "en-US" };
    assert.equal(formatter("compact", en)(1_250_000), "1.3M");
    assert.equal(formatter("text", en)("001.50"), "001.50");
    assert.equal(formatter("text", en)(1234), "1234");
    assert.equal(formatter("number", en)(""), "");
    assert.equal(formatter("number", en)("001.50"), "1.5");
    assert.equal(formatter("bytes", en)(null), "");
});

test("time and datetime show the wall clock in UTC", () => {
    const en = { locale: "en-GB" };
    const moment = Date.UTC(2026, 2, 4, 17, 8, 59);
    assert.equal(formatter("time", en)(moment), "17:08");
    assert.equal(formatter("datetime", en)(moment), "4 Mar 2026, 17:08");
    assert.equal(formatter("time", en)("n/a"), "n/a");
    assert.equal(formatter("date", en)(null), "");
});
