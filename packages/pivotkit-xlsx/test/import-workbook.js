// The browser benchmark's pair of workbooks. A fixed seed gives both the same values. A second
// seed picks a fill on every formatted cell, independently of the values. Stream the worksheet to
// disk so neither its XML nor the whole ZIP is held while a browser reads it.
import { closeSync, openSync, writeSync } from "node:fs";
import { strToU8, unzipSync, Zip, ZipDeflate } from "fflate";
import { columnLetter, makeXlsx, random } from "./make-xlsx.js";

const NS = 'xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"';
const FILL_COUNT = 256;
const columns = Array.from({ length: 20 }, (_, i) => columnLetter(i));

/** 256 solid fills after Excel's two reserved ones. None of the formats turns a number into a date. */
function styles() {
    const fills = ['<fill><patternFill patternType="none"/></fill>', '<fill><patternFill patternType="gray125"/></fill>'];
    const formats = ['<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'];
    for (let i = 0; i < FILL_COUNT; i++) {
        const rgb = (0xc0e000 + i).toString(16);
        fills.push(`<fill><patternFill patternType="solid"><fgColor rgb="FF${rgb}"/></patternFill></fill>`);
        formats.push(`<xf numFmtId="0" fontId="0" fillId="${i + 2}" borderId="0" xfId="0" applyFill="1"/>`);
    }
    return strToU8(`<styleSheet ${NS}><fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts><fills count="${fills.length}">${fills.join("")}</fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="${formats.length}">${formats.join("")}</cellXfs></styleSheet>`);
}

/**
 * Ten synthetic reference codes (32 characters each) and ten numbers per row. The formatted file
 * grows to the target in decimal MB. The plain file takes its row count.
 * @param {string} path
 * @param {{ targetMB?: number, rows?: number, check?: () => void }} options
 */
export function workbook(path, { targetMB, rows, check }) {
    const formatted = targetMB !== undefined;
    const values = random(44);
    const fills = random(97);
    const code = Buffer.alloc(24);
    const reference = () => {
        for (let i = 0; i < code.length; i += 4) code.writeUInt32LE(Math.floor(values() * 2 ** 32), i);
        return code.toString("base64");
    };
    const row = (n) => {
        let xml = `<row r="${n}">`;
        for (const [i, letter] of columns.entries()) {
            const style = formatted ? ` s="${1 + Math.floor(fills() * FILL_COUNT)}"` : "";
            xml += `<c r="${letter}${n}"${style}`;
            if (n === 1 || i < 10) xml += ` t="inlineStr"><is><t>${n === 1 ? letter : reference()}</t></is></c>`;
            else xml += `><v>${Math.floor(values() * 1e8)}</v></c>`;
        }
        return xml + "</row>";
    };
    const fd = openSync(path, "wx");
    let bytes = 0;
    let unpacked = 0;
    try {
        const zip = new Zip((error, chunk) => {
            if (error) throw error;
            for (let i = 0; i < chunk.length;) i += writeSync(fd, chunk, i, chunk.length - i);
            bytes += chunk.length;
        });
        // Use the test generator's workbook, relationships and part types. Only the data and the
        // formatted file's styles differ from this small skeleton.
        const parts = unzipSync(makeXlsx({ sheets: [{ name: "Sample", rows: [] }] }));
        const sheetName = "xl/worksheets/sheet1.xml";
        delete parts[sheetName];
        if (formatted) parts["xl/styles.xml"] = styles();
        for (const [name, data] of Object.entries(parts)) {
            const file = new ZipDeflate(name);
            zip.add(file);
            file.push(data, true);
            unpacked += data.length;
        }
        const sheet = new ZipDeflate(sheetName);
        zip.add(sheet);
        const pane = formatted ? '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' : "";
        let xml = `<worksheet ${NS}><sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews><sheetData>${row(1)}`;
        const flush = (final) => {
            const data = strToU8(xml);
            unpacked += data.length;
            sheet.push(data, final);
            xml = "";
            check?.();
        };
        let count = 0;
        while (formatted ? bytes < targetMB * 1e6 : count < rows) {
            if (count >= 1_048_575) throw new Error("Too many rows for one worksheet");
            xml += row(++count + 1);
            if (count % 256 === 0) flush(false);
        }
        xml += "</sheetData>";
        if (formatted) xml += `<autoFilter ref="A1:T${count + 1}"/>`;
        xml += "</worksheet>";
        flush(true);
        zip.end();
        return { rows: count, bytes, unpacked };
    } finally {
        closeSync(fd);
    }
}
