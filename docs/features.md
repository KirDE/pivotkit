---
title: Features
description: Find a task in pivotkit, from loading a file to sharing a report. Follow the links to the steps, settings and examples.
---

# Features

Visit the [start page](index.md), [try a sample report](demo.md), [learn with real data](learn.md) or
[compare pivotkit with other components](compare.md).

## Load your own data { #import }

<span id="loading-files"></span><span id="data"></span>

- [Open a CSV, TSV, JSON or Excel file](use/load-data.md) or [paste cells](use/load-data.md#paste-cells).
- [Check column types, change sheets or restore the original data](use/load-data.md#after-loading).
- [How the reader recognises headers, dates, numbers and identifiers](reference/import.md).
- [Pass data to the engine](reference/core.md#data), [allow imports](reference/react-files.md#prop-allowimport) or [add the Excel reader](reference/plugins.md#pivotkit-xlsx).

## The field list and the zones { #zones-and-fields }

- [Search for fields, add them to zones and swap the axes](use/fields.md).
- [Make room on a low screen](use/layout.md#a-low-report).
- [Show a table and chart side by side](use/charts.md#both).
- [Set labels, descriptions, links and defaults from a schema](concepts/fields.md).

<span id="table"></span>

- [Expand and collapse rows in the table](use/fields.md#the-table).

## Filters { #filters }

- [Search for items and check their row counts](use/filters.md#filter-by-values).
- [Pick a date range that moves with the data or with today](use/filters.md#quick-choices-for-dates).
- [Set rules on names, values and totals](use/filters.md#value-filter).
- [Keep the top or bottom items, including ties](use/filters.md#top-n).
- [How filters combine](use/filters.md) and [how to write them in a view](concepts/filters.md).

## Dates and number ranges { #dates }

- [Group dates by time period or numbers by range](use/values.md#dates-and-number-ranges).
- [Compare the same months or quarters across years](use/filters.md#years-combined).
- [Date units, time zones and numeric intervals](concepts/dates.md).

## Values { #values }

- [Choose a sum, average, distinct count or another calculation](use/values.md#summarize-by).
- [Show shares, differences, running totals and ranks](use/values.md#show-as).
- [Format numbers](use/values.md#number-format) and [add colour scales or data bars](use/values.md#highlight).
- [Name a value](use/values.md#name) and [change its settings](use/values.md).
- [Calculations and formats in the engine](concepts/values.md).

## Totals and sorting { #sorting }

- [Show or hide subtotals and grand totals](use/fields.md#the-table).
- [Sort by name, by value or in a custom order](use/filters.md#sorting).

## The rows behind a number { #drill-down }

- [Inspect the rows behind a table value or chart mark](use/drill-down.md).
- [Set row limits and handle cell clicks in React](reference/react.md#props).

## Charts { #chart }

- [Choose a chart and adjust its display](use/charts.md).
- [Zoom and hide series](use/charts.md#zoom-and-series) or [group small slices](use/charts.md#many-slices).
- [Add a target, average or trend](use/chart-settings.md#reference-lines) and [mark high and low points](use/chart-settings.md#high-and-low-points).
- [Chart settings and series colours in a view](concepts/charts.md).

## Views, saving and sharing { #saved-views }

<span id="sharing"></span>

- [Undo changes, save a view or send a link](use/views.md).
- [How a view works](concepts/views.md) and [what a view file holds](reference/view-file.md).
- [Offer templates](concepts/templates.md) and [share views in an app](concepts/sharing.md).
- [Open a report with filters from a dashboard](concepts/sharing.md#link-params).

## Explanations, tips and messages { #tips }

- [Find commands on small screens](use/layout.md) and [check what changes together](use/behaviour.md).
- [Ask for help in the report](use/help.md).
- [Choose which tips to show](reference/react.md#tips) and [add your own help questions](reference/help.md).

## Keyboard and screen readers { #accessibility }

- [Move fields and use menus with the keyboard or a screen reader](use/keyboard.md).
- [Known limitations, tests and how to report a barrier](https://github.com/eizedev/pivotkit/blob/main/ACCESSIBILITY.md).

## Languages { #languages }

- [Use the report in German](use/layout.md#in-german).
- [Translate labels and set the locale for dates and numbers](reference/localisation.md).

## Theming { #theming }

- [Choose light or dark and set colours, fonts and spacing](reference/theming.md).

## Exports and the source data { #export }

- [Export to Excel, CSV or HTML, print or save as PDF](use/export.md).
- [Copy the table or its data as JSON, or save the chart as PNG or SVG](use/export.md#what-each-one-holds).
- [Choose CSV for Excel or unchanged CSV](use/export.md#csv-for-excel-or-unchanged).
- [Download source rows](use/export.md#the-table-or-the-rows-behind-it) or [configure data exports](reference/react-files.md#prop-exportdata).

## Reports without a browser and the command line { #reports-without-a-browser }

- [Render a report in Node](getting-started/report.md) with [pivotkit-report](reference/report.md).
- [Design a print template](reference/print-template.md) and [apply a corporate design](reference/corporate-design.md).
- [Run the first command](getting-started/cli.md) or [look up a command and its options](reference/cli.md).
- [Suggest a view from a file](reference/cli-layout.md) or [work with a server](reference/cli.md#with-a-server).

## REST service and container { #rest }

- [Start the REST service](getting-started/rest.md) and [look up its operations](reference/rest.md).
- [Check a configuration](reference/rest-settings.md#check-config) and [read the logs](reference/operations.md).
- [Manage tokens and keys](reference/tokens.md) and [choose credentials](reference/tokens.md#credentials).
- [Use signed tokens](reference/tokens.md#signed-tokens) or [tokens from another system](reference/tokens.md#external-issuers).
- [Configure multiple issuers](reference/sign-in.md#issuers) or [sign in from the command line](reference/sign-in.md#sign-in-cli).
- [Set access profiles](reference/rest-settings.md#profiles) and [protect the REST service](server-security.md#rest).
- [Connect data sources](reference/sources.md) and [offer saved views](reference/named-views.md#views).
- [Read an HTTP API](reference/sources.md#http) or [start from OpenAPI](reference/openapi-sources.md#openapi).
- [Send rows to live reports](reference/records.md#records) and [offer parameter choices](reference/sources.md#http-options).
- [Set live link access](reference/records.md#records-access) and [name groups](reference/records.md#records-group-titles).
- [Share a download link](reference/delivery.md) or [send a report to storage](reference/delivery.md#upload).
- [Run the container](getting-started/server-in-5-minutes.md) and [get the first token](reference/tokens.md#first-start).
- [Configure the image](reference/container.md), [serve the docs](reference/container.md#docs) or [deploy on Kubernetes](getting-started/kubernetes.md).
- [Use your own name and links](reference/branding.md).

## AI clients (MCP) { #mcp }

- [Connect an AI client](getting-started/mcp.md) and [find an MCP tool](reference/mcp.md).
- [Control what each field reveals](reference/mcp.md#policy) and [set rules per client](reference/client-policies.md#per-client).
- [Check what a client can read outside pivotkit](model-data.md#beyond-policy) and [protect the MCP server](server-security.md#mcp).
- [Check when a source was read](reference/rest.md#source-list) or [send data with a request](reference/mcp.md#data).
- [Return a small result without saving a file](reference/mcp.md#inline-only).
- [Use the pivotkit skill](reference/mcp.md#skill).

## Security { #security }

- [What reaches an AI model](model-data.md) and [what the service stores](privacy.md).
- [What the host must protect](security.md) and [how pivotkit handles untrusted views and files](file-security.md).

## Limits and performance { #limits }

- [Check the limits on files and calculations](concepts/limits.md#limits).
- [How the engine counts work](concepts/limits.md).
- [Browser measurements](concepts/performance.md) and [web component size](reference/element.md#bundle-size).

## Packages and integrations { #embedding }

<span id="props-and-attributes"></span>

- [Pick a package](embed/index.md) or [use the web component](reference/element.md).
- [Load live rows](reference/live-rows.md) and [handle loading, errors and retries](reference/live-rows.md#states).
- [Integration recipes](embed/recipes.md) and [PowerShell Universal](getting-started/react.md#powershell-universal).
