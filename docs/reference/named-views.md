---
title: Named views
description: How to publish a view for a data source in pivotkit-server and pivotkit-mcp, where callers can use its name, and how to check the configuration.
---

# Named views { #views }

A named view is a view the operator publishes for a [data source](sources.md). A caller passes
its name instead of the whole view. A view a person saved in the browser (Views, Download view)
works as it is.

## Configure a source

```json
{
  "sources": {
    "sales": {
      "file": "data/sales.csv",
      "views": {
        "by-region": "views/by-region.pivotkit.json",
        "top-5": { "name": "Top 5 products", "view": { "rows": ["Product"], "values": [{ "field": "Sales", "agg": "sum" }] } }
      },
      "viewsDir": "views/sales"
    }
  }
}
```

- `views` maps a name to a view file's path or to a view written in place.
- A view written in place is one of these:
    - a view file (`"format": "pivotkit-view"`)
    - `{ "name": "...", "view": { ... } }`, with both keys
    - a bare view, such as `{ "rows": ["Region"] }`
- `viewsDir` is a folder of view files. Each file's name without `.pivotkit.json` or `.json` is its
  view's name. The browser's `by-region.pivotkit.json` is the view `by-region`. Folders inside it
  are not read.
- A name has letters, digits, `-` and `_`, at most 80 characters.
- A view's title is the view file's `name`, else the view's name. Its description is the view
  file's `description`.
- Paths are relative to the configuration file.

## Where views appear

- `list_sources` and `describe_source` list each view's `name`, `title` and `description`.
- REST's [`GET /sources/{id}/views/{name}`](rest.md#named-views) gives the view itself.
- `render_view`, `create_link`, `draft_schedule` and the [rows route](records.md#records-fields)
  take a name as `view`, such as `"view": "by-region"`, or the view's JSON text. On the rows route,
  the fields the view uses leave.
- `validate_view` and `describe_view` take the view itself, not a name.
- A view file's `source` is ignored. A link and a draft name the source the caller asked for.

???+ note "What a caller learns of a view"

    - A view that uses a field hidden from the caller is not listed. Its name answers as a name that
      does not exist, and an error never suggests it.
    - The listing is decided without the data, so a field that may be hidden counts as hidden: one named
      like a column without a header (`Column 3`, `Column 3 (2)`), unless it has a rule of its own.
      With a JSON answer over HTTP, a second `Cost (2024)` is read as `Cost (2)`: the strictest rule on
      `Cost` with any number counts for a view's `Cost (2)`.
    - A link, a draft and `GET /sources/{id}/views/{name}` carry the view itself. A view that holds
      values of a field the caller sees at `summary` gets none of them (`NOT_ALLOWED`). A field at
      `show` or `values` is fine; the `GET` reads no data, so `values` by the
      [automatic rule](mcp.md#auto-values) counts as `summary` there.
    - Values are a filter's items or values, a relative range's own anchor date, a custom sort order,
      the column a sort by a value goes by, collapsed groups, and hidden series or series colours of
      the chart. Numbers an author writes, such as a chart's target, and free text, such as a title,
      are not checked: keep data out of them. `render_view` still makes its report as a file.
    - A view's findings follow the policy as any view's do.

??? note "Reading, limits and check-config"

    - The files are read on every request, as a [print template](print-template.md) is. A file
      dropped into the folder is there on the next call. No restart is needed.
    - A file is read the safe way: a regular file, at most 256 KiB. A symbolic link is followed, and a
      file swapped while it is read is refused.
    - A request for one view reads only that view's file.
    - A source publishes at most 100 views: those in the configuration, then the folder's first files
      by name. More files are left out, with a `PROBLEM` the server starts with. A file added while
      the server runs whose name sorts early can push the last view out.
    - A listing gives each view's description up to 500 characters, and at most 10,000 characters
      of descriptions per source. Later views keep their name and title.
    - The start and `check-config` read every view and check what needs no data: `rows` being a
      list, an unknown key or aggregator. They do not stop on field names, since the data may change.
    - These stop the start: a file that is no view, a name taken twice.
    - A file in the folder whose name is no view name, such as a browser's `My view (1).json`, is
      skipped with a warning. Rename it to use it.
    - The views of a file that is not there (a `PROBLEM` the server starts with) or turns broken while
      the server runs (the log says why, once) are left out until it can be read.
    - For a file source, `check-config` warns about a view that needs a field the data does not
      have.
    - `check-config` lists the views per source and the fields each one needs:

    ```text
    Named views (2):
      sales:
        by-region (views/sales/by-region.pivotkit.json): needs Region, Sales
        top-5 (in the configuration): needs Product, Sales
    ```
