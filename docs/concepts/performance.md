---
title: Browser performance
description: Time to the first table, later clicks and memory use for reports with up to a million rows in Chromium, Firefox and WebKit.
---

# Browser performance

## Measured in the browser

`npm run bench:browser` hands the playground's generated data to `<PivotReport>` in Chromium,
Firefox and WebKit. The data has a fixed seed: sales with 9 columns, IT tickets with 10. The script
measures, in the page, the time from the data handed over to the first table on screen. That time
covers `encode`, `computePivot`, `toGrid` and React's render together. Each number is the median of
5 runs, each in a new page of the same browser process.

The setup, for the numbers added on 2026-11-12:

- one Mac (Apple M4, 10 cores, 16 GB, macOS 27)
- the browsers of Playwright 1.64.1 (Chromium 156, Firefox 157, WebKit 27.2), headless
- a machine otherwise lightly loaded (load average about 3 to 4)

These are numbers of one machine. A slower laptop or a busy machine takes longer. A run while other
browser tests ran took up to 1.7 times as long.

| View | Rows | Chromium | Firefox | WebKit | Memory (Chromium): data + report |
| --- | ---: | ---: | ---: | ---: | ---: |
| Sales: sum, 2 row fields x 1 column field | 100,000 | 143 ms | 132 ms | 157 ms | 10 + 13 MB |
| | 250,000 | 294 ms | 277 ms | 304 ms | 25 + 25 MB |
| | 500,000 | 555 ms | 512 ms | 550 ms | 50 + 45 MB |
| | 1,000,000 | 1.0 s | 1.0 s | 1.0 s | 100 + 85 MB |
| Tickets: median by month (date grouping), filtered | 100,000 | 187 ms | 183 ms | 185 ms | 15 + 19 MB |
| | 250,000 | 400 ms | 402 ms | 404 ms | 37 + 40 MB |
| | 500,000 | 801 ms | 755 ms | 771 ms | 73 + 75 MB |
| | 1,000,000 | 1.6 s | 1.5 s | 1.7 s | 147 + 145 MB |
| Tickets: unique count of the ticket ID + median | 100,000 | 221 ms | 214 ms | 205 ms | 15 + 24 MB |
| | 250,000 | 484 ms | 507 ms | 474 ms | 37 + 51 MB |
| | 500,000 | 987 ms | 1.0 s | 944 ms | 73 + 98 MB |
| | 1,000,000 | 2.0 s | 2.5 s | 1.9 s | 147 + 194 MB |

`encode` is most of it: about 1 to 1.5 s per million rows in each browser. The most expensive
aggregation is the unique count of a column whose every value is distinct. There, `computePivot`
takes 0.5 s per million rows in Chromium and WebKit, and 1 s in Firefox. No size hit a limit or
crashed. The sales view's row count matched at every size. The other views have no such check. A
million rows is exactly the default `rows` limit.

The page cannot paint while the report builds the first table. The report shows its skeleton first.
Then the whole build runs as one task, so the page does not react to clicks or scrolling for that
time. Chromium reports one long task almost as long as the time in the table.

The next table shows the steps of a person on the sales view after the first table, by real clicks.
Each time runs from the click to the start of the first frame with the result in the page. It does
not include that frame's last layout and paint, so these are lower bounds. Each cell is the range
across the three browsers:

| Step | 100,000 | 250,000 | 500,000 | 1,000,000 |
| --- | ---: | ---: | ---: | ---: |
| Open a field's filter values | 11-15 ms | 17-20 ms | 25-32 ms | 41-55 ms |
| Take a value out of the filter | 19-23 ms | 32-40 ms | 52-68 ms | 90-124 ms |
| Add a field to Rows | 20-29 ms | 26-37 ms | 39-57 ms | 66-98 ms |
| Export XLSX (the table, 5 KB) | 13-15 ms | 12-14 ms | 12-14 ms | 13-16 ms |
| Switch to the chart (ECharts loaded on first use) | 61-78 ms | 70-93 ms | 84-114 ms | 109-151 ms |

During a step, the page could not paint for at most the step's time. For the chart it was less,
33 to 91 ms, because part of its time goes to waiting for the ECharts file. The XLSX export writes
the grid, not the rows, so its time does not grow with the data.

Memory was measured in Chromium only, through the DevTools protocol. It is the page's JavaScript
memory after a garbage collection: the heap, the ArrayBuffers of the encoded columns and the DOM.

- "Data" is the generated row objects, which the host holds anyway.
- "Report" is what the report adds to them: encoded columns, caches, the pivot, React's tree.

Generated rows repeat a few strings. Rows parsed from JSON with many distinct texts take more.

Not measured:

- Memory in Firefox and WebKit, which have no interface for it.
- The peak memory while the table is built. Only what stays after it was measured.
- Long tasks in Firefox and WebKit, which do not report them. The longest gap between two animation
  frames, measured in all three, stands in for it.
- Loading a file into the report (see [pivotkit-xlsx](../reference/plugins.md#pivotkit-xlsx)).
- Other views: many distinct row labels, many fields, "show values as".
- Drill-down and scrolling.
- Phones, Windows, Linux and other machines.
- A visible window, not headless.

What this means for a host:

- **Up to about 250,000 rows** is comfortable. The first table takes about 0.15 to 0.5 s, a filter
  or a field under 40 ms, the chart under 100 ms.
- **500,000 rows** is usable. The first table takes about 0.5 to 1 s, a filter or a field up to about
  70 ms.
- **1,000,000 rows** works, but the start is slow. The first table takes 1 to 2.5 s, and the page is
  frozen meanwhile. A filter or a field takes about 0.1 s. The report keeps about as much memory
  again as the host's rows, more with medians and unique counts.
- **More than a million rows**: aggregate on the server first. See
  [More than a million rows](#more-than-a-million-rows).
- At 1,000,000 rows, the unique count + median view counts 80,000,000 of `work`'s 100,000,000:
  rows x 2 x 2 x 2 values x 10 for aggregations that keep values. pivotkit would refuse one more row
  field. Raise `work` together with `rows`. Each such aggregation keeps an entry per row and cell,
  about 10 to 40 bytes each (see [how the defaults were chosen](limits.md#why-the-defaults-are-what-they-are)).

## More than a million rows

A million rows is the default `rows` limit and the largest size measured, for data the browser loads
itself. A live report gets at most `rest.records.maxRows` rows per answer, 50,000 by default. The
operator can raise it ([limits](../reference/records.md#records-limits), [sizing](../reference/records.md#records-sizing)). For more:

1. **Aggregate on the server first**, where the rows are stored, with SQL `GROUP BY` or an API that
   returns totals. Group by the fields people put into Rows, Columns and Filters, and pass the
   smaller result. Sums add up again in the report: pass a count as a column and sum it too. An
   average, a median or a distinct count of the original rows cannot be computed again from groups.
   Compute those on the server at the level the report shows.
2. **Or build the table on the server.** [pivotkit-core runs in Node](../getting-started/engine.md#on-a-server).
   Send the grid or the XLSX file to the page.
3. **Or raise the `rows` limit** (`limits={{ rows: 2_000_000 }}`). That was not measured. From
   100,000 to 1,000,000 rows, the times and the memory grew about in proportion to the rows. So
   expect seconds of a frozen page, and memory on top of the host's own rows. Raise `work` with it
   for medians and unique counts (see above).
