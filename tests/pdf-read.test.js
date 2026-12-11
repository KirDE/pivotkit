// tests/browser/pdf-read.js, the reader report-pdf.spec.js checks a printed report with, on a PDF built
// here the way Chromium writes one (a classic xref table, Flate streams, a font's ToUnicode map, a form
// drawn with Do), so a change to the reader is checked without a browser. Built, not committed: the
// offsets of the xref table come from the bytes written.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { readPdf } from "./browser/pdf-read.js";

/** A PDF of the objects 1..n (a dictionary, or a dictionary with its stream) and its xref table. */
function pdfOf(objects) {
    const parts = [Buffer.from("%PDF-1.4\n", "latin1")];
    let at = parts[0].length;
    const offsets = objects.map((o, i) => {
        const head = `${i + 1} 0 obj\n${typeof o === "string" ? o : o.dict}\n`;
        const body = typeof o === "string" ? Buffer.from(`${head}endobj\n`, "latin1") : Buffer.concat([Buffer.from(`${head}stream\n`, "latin1"), o.stream, Buffer.from("\nendstream\nendobj\n", "latin1")]);
        parts.push(body);
        const offset = at;
        at += body.length;
        return offset;
    });
    const rows = offsets.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("");
    parts.push(Buffer.from(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${rows}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${at}\n%%EOF\n`, "latin1"));
    return Buffer.concat(parts);
}

const stream = (text, dict = "") => ({ dict: `<< ${dict} /Length ${Buffer.byteLength(text, "latin1")} >>`, stream: Buffer.from(text, "latin1") });
const cmap = (range, body) => stream(`begincmap\n1 begincodespacerange\n${range}\nendcodespacerange\n${body}\nendcmap`);

test("pdf-read: pages in tree order with their text and fills, through Flate, ToUnicode, TJ and forms", () => {
    const pageA = "BT /F1 12 Tf (Hi\\051) Tj ET 0.2 0.4 0.6 rg BT /F1 12 Tf [<0102> -100 (a)] TJ ET /X1 Do";
    const packed = deflateSync(Buffer.from(pageA, "latin1"));
    const pdf = pdfOf([
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >>",
        "<< /Type /Page /Parent 2 0 R /Resources << /Font << /F1 6 0 R >> /XObject << /X1 9 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Pages /Parent 2 0 R /Kids [10 0 R] /Count 1 >>",
        // the length of a page's stream in an object of its own, as Chromium writes it
        { dict: "<< /Filter /FlateDecode /Length 11 0 R >>", stream: packed },
        "<< /Type /Font /Subtype /Type3 /ToUnicode 7 0 R >>",
        cmap("<00> <FF>", "6 beginbfchar\n<48> <0048>\n<69> <0069>\n<29> <0029>\n<01> <20AC>\n<02> <00FC>\n<61> <0061>\nendbfchar"),
        "<< /Type /Font /Subtype /Type0 /ToUnicode 12 0 R >>",
        stream("BT /F2 9 Tf <00410042> Tj ET 1 0 0 rg", "/Type /XObject /Subtype /Form /Resources << /Font << /F2 8 0 R >> >>"),
        "<< /Type /Page /Parent 4 0 R /Resources << /Font << /F1 6 0 R >> >> /Contents [13 0 R 14 0 R] >>",
        String(packed.length),
        cmap("<0000> <FFFF>", "1 beginbfrange\n<0041> <0042> <0058>\nendbfrange"),
        // "endobj" inside a stream's bytes does not end the object: the xref table places each one
        stream("% endobj\nBT /F1 10 Tf (i) Tj ET"),
        stream("0 0 0 rg BT /F1 10 Tf <48> Tj ET")
    ]);
    assert.deepEqual(readPdf(pdf), {
        count: 2,
        pages: [
            { text: "Hi)\n€üa\nXY\n", fills: ["51 102 153", "255 0 0"] },
            { text: "i\nH\n", fills: ["0 0 0"] }
        ]
    });
});

test("pdf-read: a PDF without a classic xref table is refused by name", () => {
    const head = "%PDF-1.5\n";
    const pdf = Buffer.from(`${head}1 0 obj\n<< /Type /XRef >>\nendobj\nstartxref\n${head.length}\n%%EOF\n`, "latin1");
    assert.throws(() => readPdf(pdf), /pdf-read: no classic xref table/);
});
