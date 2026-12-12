/*
 * The parser of a sheet, read-excel-file, behind an object: the tests replace `readSheet` to see what
 * reaches it (reader.test.js, the used range); nothing else does.
 */
import { readSheet } from "read-excel-file/universal";

export const parser = { readSheet };
