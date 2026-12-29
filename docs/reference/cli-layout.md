---
title: A view from the data's fields with pivotkit-cli
description: Use pivotkit describe and render to draft a view with --suggest, choose fields with layout flags and map renamed fields with --map.
---

# A view from the data's fields { #a-view-from-the-datas-fields }

Point the [command line](cli.md) at a file and get a view without opening the browser:

- `describe --suggest` writes a draft view file.
- `render` with layout flags renders without a view file.
- `render --suggest` renders the draft at once.

```bash
pivotkit describe sales.xlsx --suggest -o draft.pivotkit.json       # a draft view file
pivotkit render draft.pivotkit.json --data sales.xlsx -o draft.html  # the report of it
pivotkit render sales.xlsx --suggest -o draft.html                   # both in one step
pivotkit render sales.xlsx --rows Region --cols "Order date" --group "Order date:yearQuarter" \
  --values sum:Revenue -o by-quarter.html --save-view by-quarter.pivotkit.json
```

[Getting started](../getting-started/cli.md#from-your-file) shows a draft and how to change it.

## What --suggest picks { #suggest }

| Part | Rule |
| --- | --- |
| Rows | The first text field with 2 to 50 values that repeat (not every row its own value) and no identifier's name. |
| Columns | The first date, grouped by its span: up to 62 days by day, up to two years by month, up to six years by quarter, longer by year, named as the report names a date it groups (`Order date by month`). Without a date: the next text field with up to 12 values. Without a text field on the rows, the date goes to the rows. |
| Values | The first number field whose name is no identifier (its last word ID, Nr, No, Number, Key or `#`), summed. With none, the count of rows. |

The rules read the fields' types and counts, not what they mean: a temperature or a price is summed
like revenue.

The lines on stderr name the other fields a part could take, and a line to paste that changes one
part. Every layout flag given with `--suggest` replaces that part of the draft
(`--values "average:Mean °C"` keeps the suggested rows and columns).

The draft is a view file of format 2:

- Its name is `Draft: ` and what it shows.
- Its description says where it came from.
- It names the data as the report names a loaded file, with the sheet of a workbook
  (`source.params.sheet`), so **Views**, **Open view file** in the report opens it on that file and
  sheet.

The draft is checked against the data as `validate --strict` would. A field the data lacks
(`--rows Nope`) is a [data mismatch](cli.md#data-mismatch) that lists the data's fields. The same file
gives the same draft on every machine. `--locale` changes the names of groupings and of the view.

Without `-o`, the view file goes to stdout (`pivotkit describe x.csv --suggest > x.pivotkit.json`).
With `--json`, it is the `view` key of the object instead. With `-o` and `--json`, the object has
`output` (`{ file, bytes }`) and no `view`. `describe` without `--suggest` writes nothing, and its
layout flags and `-o` are a usage error there.

For a file that looks like an exported pivot result (a `Grand Total` column, `Sum of …` headers),
the message says so, with what to take instead, as for a view that [does not fit](cli.md#data-mismatch).

Nothing to group by is an error, `noSuggestion` (exit 1). Examples are a workbook whose first sheet
is a note, or a file of one column of different values. Nothing is written unless `--lenient`. For a
workbook, the error names the other sheets and the command for one:

```text
error noSuggestion: the sheet "Readme" of book.xlsx has nothing to group by (no text field with 2 to 50 values that repeat, and no date)
  the workbook's other sheets: "2025", "2026"; try: pivotkit describe book.xlsx --suggest --sheet 2025
```

## Layout flags { #layout-flags }

`render` with any of `--rows`, `--cols`, `--values`, `--group`, `--filter` or `--chart-type` (or
`--suggest`) makes its view from the data's fields.

- The data is the argument or `--data`. Both together are a usage error.
- A view (the argument, `--link`) and layout flags together are a usage error too. So
  `pivotkit render sales.csv` alone still asks for a view.
- A view file given as the data (`pivotkit render view.json --rows Region`,
  `describe view.json --suggest`) is a usage error that says to give the data, or how to run the
  view.

The view runs as a view file would: checked with "did you mean" hints, exit codes 0, 1 and 2 as for a
view.

- **One value names one thing**, and each flag may be repeated, outer first: `--rows Region --rows
  Product`. There are no comma lists, so a field name may hold commas, spaces and colons (`--rows
  "Revenue, EUR"`). Names match in any case and are written as the data spells them.
- **`--values`**: `<agg>:<field>` splits at the first colon only when what is before it is an
  aggregator (`sum`, `average`, `count`, `countUnique`, `median`, `min`, `max`, …, any case). So
  `"sum:Time: start"` sums the field `Time: start`. A field named exactly as the whole value wins.
  A misspelt aggregator before a field of the data (`summ:Revenue`) is a usage error with the one
  meant. A name from another tool, such as `avg`, gets a hint: did you mean average?
  `count` alone counts the rows.
- **`--group`**: `<field>:<unit>`, the unit after the last colon, or `<field>:bin:<size>` for number
  ranges. The units are the view file's: `year`, `yearQuarter`, `yearMonth`, `yearWeek`, `day` along
  the time line (Jan 2025, Feb 2025), and `quarter`, `month`, `week`, `weekday`, `hour` repeating
  (Jan to Dec of every year together). The grouping takes its field's place on the axes. A grouping
  whose field is on no axis is a warning `unusedGroup`. A date on an axis without `--group` is grouped
  by its span, as the report groups a date it places. An `info` finding `dateGrouped` says so.
- **`--filter`** has a short form and a JSON form:
    - `Field=Item` keeps the rows of one item: `--filter Country=Germany`. It splits at the `=` after
      a field of the data, so a name and an item may hold `=`. When two `=` follow field names, the
      first wins. With fields `a` and `a=b`, `a=b=c` keeps the item `b=c` of `a`. With a server, the
      data's fields are not known first, so it splits at the first `=`.
    - Write the item as the data spells it. With local data, an item of a text field in another case,
      or one that is none of its values, is a warning with the item meant. With `--strict`, the
      warning fails the run. For a number field, or with a server, only `noRowsKept` tells you.
    - The same field given again keeps each item: `--filter Country=Germany --filter Country=France`.
      A JSON filter stays its own filter. Filters keep the rows that all of them keep.
    - A value that starts with `{` or `[` is a filter as a [view](view-file.md) writes it, as JSON:
      `'{"field":"Revenue","type":"compare","op":">","value":1000}'`. A list of filters works too.
    - `@file.json` reads that JSON from a file. In PowerShell, where quoting JSON is awkward, use
      `--filter '@revenue.json'`.
    - `Field=Item` is the only short form. `Revenue>1000`, `Country!=Germany` or `Country<>Germany`
      is a usage error that gives the JSON filter it means. A value in neither form is a usage error
      with an example of each.
    - A field name that starts with `{` or `[` needs a JSON filter.
- **`--chart-type`** shows the chart of that type: the SVG, and the HTML report above the table.
  `--chart auto|on|off` keeps its meaning. With a view file, it is a usage error, since the view sets
  its chart.
- **`--save-view <file>`** writes the view used as a view file. The view file names the data as
  `describe --suggest` does. It is written only when nothing failed, or with `--lenient`. `-o` and
  `--save-view` naming one file is a usage error. `pivotkit render <saved> --data <file>` gives the
  same report.

## --map { #map }

`--map Old=New` says that the view's field `Old` is the data's `New`: a column renamed since the view
was made.

- Every place the view names the field is renamed: rows, columns, values, filters and the measures
  they go by, sort, a grouping's field. The types the view file lists are renamed too. A grouping's
  own name stays.
- It works with a view file, a link and the layout flags. With `--save-view`, it keeps the renamed
  view.
- The `=` that splits is the one whose left part the view uses, so a name may hold `=`.
- Each name mapped is an `info` finding `mapped` (`--verbose`, `--json`).
- A name the view does not use is a warning `unusedMap`.
- Two names mapped onto one, or a name mapped onto a field the view keeps, is a usage error.

```bash
pivotkit render revenue.pivotkit.json --data new-export.csv --map Revenue=Turnover -o report.html --save-view revenue-turnover.pivotkit.json
```
