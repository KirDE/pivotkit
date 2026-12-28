---
title: Compare pivot components by task
description: Compare seven pivot components for loading data, filtering, showing values, sharing and exporting reports.
---

# Compare pivot components by task

Each table compares the same seven components on one or two tasks. See the [overview](compare.md)
for releases, data sizes and where each component does the work.

The pivotkit rows follow each change to pivotkit. The other projects were checked on 2026-11-14
in each project's own documentation, README, wiki or npm entry. Cells marked ¹ were checked on
2026-11-12 or 2026-11-13 and not again. "Not found" means not found in the pages looked at, on that
date. It is not proof of absence. Paid features say so. Use the headings to jump to a task.

## Placing fields

| Component | Drag fields into rows, columns, values | Place a field without dragging |
| --- | --- | --- |
| pivotkit | [Yes](use/fields.md#adding-fields) | [Click or menu](use/fields.md#adding-fields) |
| Perspective | [Yes](https://perspective-dev.github.io/guide/how_to/javascript/viewer.html) | [Not found](https://perspective-dev.github.io/guide/how_to/javascript/viewer.html) |
| Graphic Walker | [Yes](https://github.com/Kanaries/graphic-walker#readme) | [Not found](https://github.com/Kanaries/graphic-walker#readme) |
| PivotTable.js / react-pivottable | [Rows, columns](https://github.com/nicolaskruchten/pivottable#readme) | [Not found](https://github.com/nicolaskruchten/pivottable#readme) |
| AG Grid Enterprise | [Yes (paid)](https://www.ag-grid.com/react-data-grid/tool-panel-columns/) | [Yes (paid)](https://www.ag-grid.com/react-data-grid/tool-panel-columns/) |
| Flexmonster | [Yes](https://www.flexmonster.com/user-interface/) | [Partial: keyboard menu](https://www.flexmonster.com/doc/keyboard-navigation/) |
| WebData<wbr>Rocks | [Yes](https://www.webdatarocks.com/doc/js/field-list/) | [Not found](https://www.webdatarocks.com/doc/js/field-list/) |

## Loading a file

| Component | Load your own file in the report |
| --- | --- |
| pivotkit | [CSV, JSON; Excel with a plugin; pasted cells; preview, types, sheet; host turns it on](use/load-data.md) |
| Perspective | [Not found](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [CSV, JSON; preview](https://github.com/Kanaries/graphic-walker#readme) |
| PivotTable.js / react-pivottable | [Demo page only](https://github.com/nicolaskruchten/pivottable#readme) |
| AG Grid Enterprise | [Partial (paid): .xlsx, no preview](https://www.ag-grid.com/react-data-grid/excel-import/) |
| Flexmonster | [Partial: CSV, JSON](https://www.flexmonster.com/doc/csv-data-source/) |
| WebData<wbr>Rocks | [Partial: CSV, JSON](https://www.webdatarocks.com/doc/js/csv-data-source/) |

## Filtering items

| Component | Filter by items, with search | Rules on names ("begins with") |
| --- | --- | --- |
| pivotkit | [Yes, with row counts](use/filters.md#filter-by-values) | [Yes](use/filters.md#value-filter) |
| Perspective | [Partial: in, not in](https://perspective-dev.github.io/guide/print.html) | [Yes](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Yes](https://github.com/Kanaries/graphic-walker/releases/tag/v0.4.45) | [Partial: regular expression](https://docs.kanaries.net/graphic-walker/api-reference/types) |
| PivotTable.js / react-pivottable | [Yes](https://github.com/nicolaskruchten/pivottable/wiki/Parameters) | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Parameters) |
| AG Grid Enterprise | [Yes (paid)](https://www.ag-grid.com/react-data-grid/filter-set/) | [Yes](https://www.ag-grid.com/react-data-grid/filter-text/) |
| Flexmonster | [Yes](https://www.flexmonster.com/doc/filter-by-selection/) | [Yes](https://www.flexmonster.com/doc/filter-by-condition/) |
| WebData<wbr>Rocks | [Yes](https://www.webdatarocks.com/doc/js/fields-filtering/) | [Not found](https://www.webdatarocks.com/doc/js/fields-filtering/) |

## Filtering totals

| Component | Rules on totals ("sum > 1,000") | Top N |
| --- | --- | --- |
| pivotkit | [Yes](use/filters.md#value-filter) | [Yes, with ties](use/filters.md#top-n) |
| Perspective | [Partial: in code](https://perspective-dev.github.io/guide/print.html) | [Not found](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Yes](https://github.com/Kanaries/graphic-walker/releases/tag/v0.6.0) | [Partial: row limit](https://docs.kanaries.net/graphic-walker/api-reference/types) |
| PivotTable.js / react-pivottable | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Parameters) | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Parameters) |
| AG Grid Enterprise | [Partial](https://www.ag-grid.com/react-data-grid/aggregation-filtering/) | [Not found](https://www.ag-grid.com/react-data-grid/aggregation-filtering/) |
| Flexmonster | [Yes](https://www.flexmonster.com/doc/filter-by-value/) | [Yes](https://www.flexmonster.com/doc/filter-by-value/) |
| WebData<wbr>Rocks | [Partial: top N only](https://www.webdatarocks.com/doc/js/fields-filtering/) | [Yes](https://www.webdatarocks.com/doc/js/fields-filtering/) |

## Working with dates

| Component | Relative dates ("last 3 months") | Dates by year, quarter, month |
| --- | --- | --- |
| pivotkit | [Yes](use/filters.md#quick-choices-for-dates) | [Yes, as placed](use/values.md#dates-and-number-ranges) |
| Perspective | [Partial: expressions](https://perspective-dev.github.io/guide/print.html) | [Partial: no quarter](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Not found](https://docs.kanaries.net/graphic-walker/api-reference/types) | [Partial: in the spec](https://github.com/Kanaries/graphic-walker#readme) |
| PivotTable.js / react-pivottable | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Parameters) | [Partial: developer](https://github.com/nicolaskruchten/pivottable/wiki/Derived-Attributes) |
| AG Grid Enterprise | [Yes, opt-in](https://www.ag-grid.com/react-data-grid/filter-date/) | [Partial: developer](https://www.ag-grid.com/react-data-grid/grouping-data/) |
| Flexmonster | [Partial: fixed periods](https://www.flexmonster.com/doc/filter-by-condition/) | [Yes, set by developer](https://www.flexmonster.com/api/field-mapping-object/) |
| WebData<wbr>Rocks | [Not found](https://www.webdatarocks.com/doc/js/fields-filtering/) | [Partial: developer](https://www.webdatarocks.com/doc/js/setting-data-types/) |

## Comparing values

| Component | Same month across years | Show values as (% of total, rank) |
| --- | --- | --- |
| pivotkit | [Yes](use/values.md#dates-and-number-ranges) | [Yes, with rank](use/values.md#show-as) |
| Perspective | [Partial: expressions](https://perspective-dev.github.io/guide/print.html) | [Partial](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Not found](https://docs.kanaries.net/graphic-walker/guides/chart-types) | [Not found](https://docs.kanaries.net/graphic-walker/guides/chart-types) |
| PivotTable.js / react-pivottable | [Partial: developer](https://github.com/nicolaskruchten/pivottable/wiki/Derived-Attributes) | [Partial: % of totals](https://github.com/nicolaskruchten/pivottable/wiki/Aggregators) |
| AG Grid Enterprise | [Not found](https://www.ag-grid.com/react-data-grid/grouping-data/) | [Partial (paid)](https://www.ag-grid.com/react-data-grid/aggregation-show-values-as/) |
| Flexmonster | [Partial](https://www.flexmonster.com/api/field-mapping-object/) | [Yes, no rank](https://www.flexmonster.com/doc/aggregation-functions/) |
| WebData<wbr>Rocks | [Partial](https://www.webdatarocks.com/doc/js/setting-data-types/) | [Yes, no rank](https://www.webdatarocks.com/doc/js/aggregation/) |

## Looking behind a value

| Component | The rows behind a value | Download the rows behind the report |
| --- | --- | --- |
| pivotkit | [Yes](use/drill-down.md) | [CSV, JSON, where the host allows](use/export.md#the-table-or-the-rows-behind-it) |
| Perspective | [Partial: click event](https://perspective-dev.github.io/guide/how_to/javascript/events.html) | [Yes: the current view](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Partial: whole data set](https://github.com/Kanaries/graphic-walker#readme) | [Not found](https://github.com/Kanaries/graphic-walker#readme) |
| PivotTable.js / react-pivottable | [Partial: developer](https://github.com/nicolaskruchten/pivottable/wiki/Renderers) | [Partial: developer](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) |
| AG Grid Enterprise | [No, in pivot mode](https://www.ag-grid.com/react-data-grid/server-side-model-pivoting/) | [Partial: not in pivot mode](https://www.ag-grid.com/react-data-grid/csv-export/) |
| Flexmonster | [Yes](https://www.flexmonster.com/user-interface/) | [Yes: drill-through](https://www.flexmonster.com/user-interface/) |
| WebData<wbr>Rocks | [Yes, view only](https://www.webdatarocks.com/doc/js/pivot-table-js-drill-through/) | [Partial: view only](https://www.webdatarocks.com/doc/js/pivot-table-js-drill-through/) |

## Charts and colours

| Component | Table and chart in one | Colour scales, data bars |
| --- | --- | --- |
| pivotkit | [Yes: bars, lines, area, pie, donut, heatmap, bars and lines, treemap](use/charts.md#chart-types) | [Yes](use/values.md#highlight) |
| Perspective | [Yes: 15+ types](https://perspective-dev.github.io/guide/how_to/javascript/viewer.html) | [Yes: gradients](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Yes: chart first](https://docs.kanaries.net/graphic-walker/guides/chart-types) | [Not found](https://docs.kanaries.net/graphic-walker/guides/chart-types) |
| PivotTable.js / react-pivottable | [Partial: add-on renderers](https://github.com/nicolaskruchten/pivottable/wiki/Optional-Extra-Renderers) | [Partial: heatmap](https://github.com/nicolaskruchten/pivottable/wiki/Renderers) |
| AG Grid Enterprise | [Partial (paid): own chart](https://www.ag-grid.com/react-data-grid/integrated-charts-pivot-chart/) | [Partial: developer](https://www.ag-grid.com/react-data-grid/cell-styles/) |
| Flexmonster | [Yes: 7 types](https://www.flexmonster.com/doc/flexmonster-pivot-charts/) | [Partial: rules only](https://www.flexmonster.com/doc/conditional-formatting/) |
| WebData<wbr>Rocks | [Partial: other libraries](https://www.webdatarocks.com/doc/js/available-tutorials-charts/) | [Partial: rules only](https://www.webdatarocks.com/doc/js/conditional-formatting/) |

## Editing and keyboard access

| Component | Undo and redo | Keyboard and accessi&shy;bility statement |
| --- | --- | --- |
| pivotkit | [Yes](use/views.md#undo-redo-start-over) | [Every action; no WCAG claim](use/keyboard.md) |
| Perspective | [Not found](https://perspective-dev.github.io/guide/print.html) | [Not found](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Yes](https://docs.kanaries.net/graphic-walker/data-viz/create-data-viz) | [Not found](https://docs.kanaries.net/graphic-walker/faq) |
| PivotTable.js / react-pivottable | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) |
| AG Grid Enterprise | [Partial: cell edits](https://www.ag-grid.com/react-data-grid/undo-redo-edits/) | [Yes; no own claim](https://www.ag-grid.com/react-data-grid/accessibility/) |
| Flexmonster | [Not found](https://www.flexmonster.com/user-interface/) | [Yes; "based on WCAG 2.1"](https://www.flexmonster.com/doc/accessibility-overview/) |
| WebData<wbr>Rocks | [Not found](https://www.webdatarocks.com/doc/js/field-list/) | [Partial: basic keys](https://www.webdatarocks.com/doc/js/technical-specifications/) |

## Languages and themes

| Component | UI languages |
| --- | --- |
| pivotkit | [2, every text replaceable](reference/localisation.md) |
| Perspective | [Partial: English](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [3](https://docs.kanaries.net/graphic-walker/guides/internationalization) |
| PivotTable.js / react-pivottable | [15 / 1](https://github.com/nicolaskruchten/pivottable/wiki/Localization) |
| AG Grid Enterprise | [46](https://www.ag-grid.com/react-data-grid/localisation/) |
| Flexmonster | [13](https://www.flexmonster.com/doc/localizing-component/) |
| WebData<wbr>Rocks | [11](https://www.webdatarocks.com/doc/js/language-localization/) |

| Component | Theming with CSS variables |
| --- | --- |
| pivotkit | [Yes: `--pk-*`](reference/theming.md) |
| Perspective | [Yes](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Partial](https://docs.kanaries.net/graphic-walker/guides/theming) |
| PivotTable.js / react-pivottable | [Partial: CSS classes](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) |
| AG Grid Enterprise | [Yes: `--ag-*`](https://www.ag-grid.com/react-data-grid/theming-css/) |
| Flexmonster | [Partial: LESS themes](https://www.flexmonster.com/doc/customizing-appearance/) |
| WebData<wbr>Rocks | [Partial: Less themes](https://www.webdatarocks.com/doc/js/custom-report-themes/) |

## Saving and sharing

| Component | Save the report as JSON | Share as a link |
| --- | --- | --- |
| pivotkit | [Yes; JSON Schema, migration](reference/view-file.md) | [Yes](use/views.md#share-a-view) |
| Perspective | [Yes; migration](https://perspective-dev.github.io/guide/print.html) | [Partial: the app's job](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Yes; JSON Schema](https://github.com/Kanaries/graphic-walker#readme) | [Not found](https://docs.kanaries.net/graphic-walker/faq) |
| PivotTable.js / react-pivottable | [Partial: the host keeps it](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) | [Not found](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) |
| AG Grid Enterprise | [Yes; migration](https://www.ag-grid.com/react-data-grid/grid-state/) | [Not found](https://www.ag-grid.com/react-data-grid/grid-state/) |
| Flexmonster | [Yes](https://www.flexmonster.com/doc/save-and-restore-report/) | [Yes, with its server](https://www.flexmonster.com/doc/share-report/) |
| WebData<wbr>Rocks | [Yes](https://www.webdatarocks.com/doc/js/saving-the-report/) | [Not found](https://www.webdatarocks.com/doc/js/saving-the-report/) |

## Exporting files

| Component | Excel (.xlsx) export | Other files |
| --- | --- | --- |
| pivotkit | [Yes, layout and highlighting kept](use/export.md#what-each-one-holds) | [CSV, HTML, PNG, SVG; PDF via the print dialog](use/export.md) |
| Perspective | [No](https://perspective-dev.github.io/guide/print.html) | [CSV, Arrow, HTML, PNG](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Not found](https://docs.kanaries.net/graphic-walker/guides/chart-export) | [CSV, SVG, PNG](https://docs.kanaries.net/graphic-walker/guides/chart-export) |
| PivotTable.js / react-pivottable | [No](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) | [TSV](https://github.com/nicolaskruchten/pivottable/wiki/Optional-Extra-Renderers) |
| AG Grid Enterprise | [Yes (paid); styles not by default](https://www.ag-grid.com/react-data-grid/excel-export/) | [CSV, print, PNG](https://www.ag-grid.com/react-data-grid/csv-export/) |
| Flexmonster | [Yes, with caveats](https://www.flexmonster.com/doc/export-report/) | [CSV, PDF, HTML, PNG](https://www.flexmonster.com/doc/export-report/) |
| WebData<wbr>Rocks | [Yes](https://www.webdatarocks.com/doc/js/exporting/) | [PDF, HTML, print](https://www.webdatarocks.com/doc/js/exporting/) |

## Running reports in a pipeline

| Component | Reports without a browser |
| --- | --- |
| pivotkit | [Node library, CLI, REST service and MCP server](embed/index.md) |
| Perspective | [Partial: engine in Node](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [No](https://docs.kanaries.net/graphic-walker/faq) |
| PivotTable.js / react-pivottable | [No](https://github.com/nicolaskruchten/pivottable/wiki/Frequently-Asked-Questions) |
| AG Grid Enterprise | [Not found](https://www.ag-grid.com/react-data-grid/excel-export/) |
| Flexmonster | [Partial: a headless browser](https://www.flexmonster.com/doc/export-report/) |
| WebData<wbr>Rocks | [Not found](https://www.webdatarocks.com/doc/js/exporting/) |

| Component | Check saved views in CI |
| --- | --- |
| pivotkit | [validate, CLI, JSON Schema](reference/cli.md#in-ci) |
| Perspective | [Partial: restore() checks](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [Partial: JSON Schema](https://github.com/Kanaries/graphic-walker#readme) |
| PivotTable.js / react-pivottable | [Not found](https://github.com/nicolaskruchten/pivottable#readme) |
| AG Grid Enterprise | [Partial: development checks](https://www.ag-grid.com/react-data-grid/dev-validation/) |
| Flexmonster | [Partial: an option](https://www.flexmonster.com/doc/options/) |
| WebData<wbr>Rocks | [Not found](https://www.webdatarocks.com/doc/js/saving-the-report/) |

## Choosing a component

| Component | Frameworks |
| --- | --- |
| pivotkit | [React 18, 19; web component; Node; REST and MCP](embed/index.md) |
| Perspective | [Web component, React, Python](https://perspective-dev.github.io/guide/print.html) |
| Graphic Walker | [React 19, plain JS](https://docs.kanaries.net/graphic-walker/api-reference/vanilla-js) |
| PivotTable.js / react-pivottable | [jQuery / React](https://github.com/plotly/react-pivottable#readme) |
| AG Grid Enterprise | [JS, React, Angular, Vue](https://www.ag-grid.com/react-data-grid/compatibility/) |
| Flexmonster | [JS, React, Angular, Vue, more](https://www.flexmonster.com/doc/) |
| WebData<wbr>Rocks | [JS, React 17, Angular, Vue](https://www.npmjs.com/package/@webdatarocks/react-webdatarocks) |

| Component | Licence |
| --- | --- |
| pivotkit | MIT |
| Perspective | [Apache-2.0](https://github.com/perspective-dev/perspective/blob/master/LICENSE.md)¹ |
| Graphic Walker | [Apache-2.0](https://github.com/Kanaries/graphic-walker/blob/main/LICENSE)¹ |
| PivotTable.js / react-pivottable | MIT¹ |
| AG Grid Enterprise | [Paid for pivoting](https://www.ag-grid.com/license-pricing/) |
| Flexmonster | [Paid](https://www.flexmonster.com/software-license-agreement/)¹ |
| WebData<wbr>Rocks | [Free, proprietary](https://www.webdatarocks.com/license-agreement/)¹ |

See [how the comparison was made](compare.md#how-this-page-was-made) for the sources and dates.
