---
title: Views and layouts in pivotkit-core
description: Describe data, build a view from field names and read or write view files, links and templates.
---

# Views and layouts in pivotkit-core

These functions belong to [`pivotkit-core`](core.md#views) unless a section names another entry
point. Treat a view from a file, link or template as user input. Before using it, call
`normalize(view, data, { limits: outsideLimits() })` against the data the reader may see.

## Checking a view

For a link, pasted JSON, an API or a language model, use `outsideLimits(limits)`. It caps the host’s
limits at the values in `OUTSIDE_LIMITS` (`{ filters: 50, json: 1000000 }`). Pass the result as
`normalize`’s `limits`. See [Views from outside](../concepts/limits.md#views-from-outside).

`normalize` resolves names against the schema or the `Encoded` data and fixed lists. It runs nothing
as code and reports each part it drops as an issue with `path`, `message`, `code`, `severity` and
`params`. By default it checks every field’s items when suggesting a correction. To choose which ones,
return `true` from `itemHints(field, code)` for the field and code (`itemCase` or `sortNoItems`).
Only `true` opts in. `validate`, `describeView` and `computePivot` take this option too.

`validate` uses the same limits. It puts issues of severity `"error"` in `errors`, and the others in
`warnings`, including warnings that only a strict check gives. `valid` is true if there are no errors.
See [Issues](../concepts/views.md#issues-for-developers) for each code’s severity.

## Describing data and views { #describing-data-and-views }

Both functions return structured summaries with a short `text` for each part. Use the text in a
log or show it to someone approving a view. In a prompt, mark field names and values as data.

### `describeSource(data, { items })`

Returns `{ rows, fields, text }`. Each field has a `name`, a `type`, its `text` and the
`aggregators` and `filters` that work on it.

- Pass rows through `encode()` first. Encoded data gives a row count and adds `distinct`, `blanks`
  and a sample of distinct `items` in data order. Number and date fields also have `min` and `max`
  where available. Dates use ISO days, with hours and minutes for dates with a time.
- A schema `{ fields }` or the fields array alone gives `rows: null` and no counts or sample values.
  Each field needs a string name and a type of `"string"`, `"number"`, `"date"`, `"boolean"` or
  `"null"`. Raw rows, a missing list of fields or a bad entry cause `INVALID_ARGUMENT`. The error
  names the first bad entry.

`DESCRIBE_LIMITS` gives the default sample size (`items`, 20 per field) and the maximum length of
a text item (`text`, 80 characters). Set `items: 0` for no samples. Field names in summaries and
messages lose control, invisible and direction characters and are cut at 80 characters. The
structured `name` keeps the original spelling. Sample strings keep their characters up to the cap.

### `describeView(view, schema, { limits, labels, locale })`

Returns the normalised `rows`, `cols`, `values`, `filters`, `derived`, `sort` and `display`, plus
`valid`, `errors` and `warnings` from `validate()`. Each filter has its own `text`, such as
`Region is one of "North", "South" (blanks dropped)`. The whole view's `text` leaves out parts
with errors and starts an invalid view with `(invalid: n errors, the parts they name are left out)`.

- `labels` supplies the [words](#describe-labels). Missing keys at any depth keep their English
  text. The labels must be an object. An unknown key, a number in place of text, a string in
  place of a table or an invalid `lang` causes `INVALID_OPTION`.
- `locale` formats filter numbers without grouping (`1,5` and `2025` for `de-DE`). Omit it for
  JSON numbers, whatever the view's locale. Dates use ISO days.
- In the text, field names, value labels, filter values and sort column keys lose the same
  characters as field names above and are cut at 80 characters. An empty label after cleaning
  falls back to the value's name, such as "sum of Units". The structured parts keep the originals.
  Errors and warnings stay in English. Their `message` is cleaned and `params` keep the names.

### `DESCRIBE_LABELS` and `describeLabels(locale, own)` { #describe-labels }

`describeLabels` returns a frozen object of labels for `describeView`. A `de` locale picks
`DESCRIBE_LABELS.de`. Other locales pick `DESCRIBE_LABELS.en`. The host's `own` labels override
entries at any depth. An explicit `own.lang` selects the base language.
Invalid overrides here cause `INVALID_ARGUMENT`.
The HTML report uses these words for its filters and summary.

- `and` joins filters in a sentence (`"; and "`, German `"; und "`). `filterList` joins filters shown
  alone, as in the HTML report's `{{filters}}` (`"; "`, German `"; und "`). German uses `"; "` between
  list items, as in `Region ist einer der Werte „North“; „South“, ohne leere Werte`.
- `top`, `invalid` and ranges accept the plural categories of `lang`, including `few` and `many`.
  In `relative` ("{field} is {range}"), each range includes its preposition ("in the last {count} days").
  For a whole unit, give `current` ("today"), `adjacent` ("yesterday") and `anchoredRanges` ("on the
  day before"). A language based on English keeps these English phrases if you translate only
  `one` and `other`.

## A view from field names { #view-from-field-names }

Both `suggestLayout` and `viewFromLayout` take a source description or its `fields` array.
The CLI uses them for its layout flags and `describe --suggest`. The operations use them for
`layout` and `suggest_view`.

```js
import { describeSource, encode, suggestLayout, validate, viewFromLayout } from "pivotkit-core";

const data = encode([
    { Region: "North", Revenue: 10 },
    { Region: "South", Revenue: 25 },
    { Region: "North", Revenue: 20 }
]);
const description = describeSource(data);
const { layout, picks } = suggestLayout(description);
const values = [{ field: "Revenue", agg: "average" }];
const { view, name, notes } = viewFromLayout({ ...layout, values }, description);
const { valid, errors } = validate(view, data);
```

Here the suggestion sums revenue. Setting `agg` to `"average"` gives the view the name
"Average of Revenue by Region". The view passes validation.

### `suggestLayout(description, { locale })`

Returns `{ layout, picks, notes }`. The suggestion uses types and counts, so it sums a temperature
just as it sums revenue.

- **Rows** take the first text or Boolean category, skipping identifier names. If known, the distinct
  count must be 2 to 50. With the row count too, at least one value must repeat.
- **Columns** take the first date field with a grouping, determined by its span or a supplied
  `by`. Without a category the date goes to rows. Without a suitable date, columns take the next
  category with up to 12 values. `SUGGEST_LIMITS` sets both category limits.
- **Values** sum the first numeric field that passes the same name check. If none does, they
  count rows.

Each pick gives its field where applicable, the alternatives in `others` and a `code` of
`category`, `date`, `secondCategory`, `firstNumber` or `countRows`. With nothing to group by,
`notes` includes `noSuggestion`. The `locale` sets the language of grouping names in `picks`.

### `viewFromLayout(layout, description, { locale })`

Returns `{ view, name, notes }`. The raw `LayoutView` becomes a `View` with `normalize(view, data).view`.
The name says what the view shows, for example "Sum of Revenue by Region and Date by month".
A `de` locale gives German names. Other locales give English names.

Every layout key is optional. Field names match case-insensitively and take the description's spelling.

- `map` renames fields first, by the rules of `renameFields`.
- `rows` and `cols` list field names. Each entry of `groups` gives `{ field, by, size }`. A grouping
  replaces its field on the axes. Dates without a grouping get one by span where possible.
- `values` lists `{ field, agg }` entries. Without `agg`, the layout sums numeric fields except
  identifiers. It counts identifiers and all other fields.
- `filters` carries the view's filters. `chart` selects a chart type.

An unknown field, aggregator or unit reaches `normalize()` so it can suggest a correction.
With a non-empty field list, a grouping on a missing field drops out, leaving the field's own name.
Notes include `dateGrouped`, `unusedGroup` (on no axis and in no filter) and `unusedMap`. A bad layout shape causes
`INVALID_ARGUMENT`. Exceeding `LAYOUT_LIMITS` (64 entries per list, 1,024 characters per name)
causes `LIMIT_EXCEEDED`.

### `renameFields(view, map)`

Returns `{ view, unused }`. Renames apply at once, ignoring case, to axes, values, filters, sort,
their measures and the source fields of groupings. A grouping keeps its own name.
Two names mapping to one, or a rename onto a field the view keeps, cause `INVALID_ARGUMENT`.

### Field names and date groups

- `isIdentifierName(name)` returns true for a last word of ID, Nr, No, Number, Key or `#`, as in
  `CustomerId`, `Order No` and `Serial#`. The report also counts these fields.
- `groupingName(field, unit, { locale, size })` uses `GROUPING_NAMES` to return a label such as
  "Date by month" or "Date nach Monat" for `yearMonth`.
- `dateUnitFor(min, max)` takes milliseconds. For a span up to 62 days it returns `day`, up to
  two years `yearMonth`, up to six `yearQuarter`, then `year`. A span under one day or a non-finite
  end gives `null`. From 1 January to 4 March in a common year is 62 days. `suggestDateUnit`
  does the same for a field.
- `monthName(month, locale)` gives the short Gregorian month name for 1 to 12, even in a locale
  with another calendar. `monthName(3, "de-DE")` gives "Mär". Numbers wrap, so 0 is December.

## View files { #view-files }

A [view file](view-file.md) records a view, its name, its source and the fields it uses.
`VIEW_FILE_FORMAT` is `"pivotkit-view"`. Writers use `VIEW_FILE_VERSION` 2. Readers also accept 1.
`VIEW_FILE_SCHEMA` gives the schema address. `VIEW_FILE_LIMITS` caps `text` at 1,000,000 characters,
`name` at 256, `description` at 2,000 and `fields` at 1,000 entries.

### `toViewFile(view, meta?, { link })`

Returns an object in [canonical key order](view-file.md#writing-a-view-file). A view must be an
object or the call throws `INVALID_ARGUMENT`. The optional `meta` can include the following.

- `name`, `description` (omitted if empty), `createdAt` (a `Date` or ISO text, omitted by default)
  and `generator` with `{ name, version }`.
- `source` with `{ id, name, params }`. Only a source with an id keeps its parameters.
- `data` (`Encoded`) to list the fields used and their types in `source.fields`.

The writer omits some chart settings at their defaults. With `link: true`, the
[link profile](view-file.md#the-link-profile) keeps only the format, format version, source id
and parameters, name and view.

### `fromViewFile(input, { data, sourceId, limits })`

Reads a view file, bare view or `{ name, view }` template as JSON text or a parsed object.
Returns a `ViewFileRead` with the raw `view`, `envelope`, `formatVersion`, `name`, `description`,
`createdAt`, `generator`, `source` and `issues` about omitted entries. Bad input gives `view: null`
and a `failed` code of `empty`, `tooLarge`, `notJson`, `notView`, `newerFormat` or `newerView`.
Reading a bad file never throws.

With `data`, `compatible` gives `{ ok, source, missing, changed, needs }`. Comparing the source id
with `sourceId` gives `same`, `other` or `unknown`. `limits` bounds source parameters.

### File text, fields and names

- `viewFileText(file)` writes JSON with a two-space indent and a trailing newline.
- `viewFileFields(view)` lists each field used by axes, values, filters or sort once, as a
  `string[]`. A grouping counts as its source field.
- `viewFileName(name)` turns "Revenue by region" into `revenue-by-region.pivotkit.json`.
  `sluggable(name)` returns `false` if the slug has no letter from A to Z or digit after removing
  accents. For example, "報告" gets the fallback `view.pivotkit.json`.
- `withoutExtension(name)` strips a final dot and 1 to 8 Latin letters or digits from a loaded
  file name. "報告.csv" gives "報告" and ".csv" gives `""`. Use it only on file names.
- `withoutOwnExtension(name, extension)` removes just the output extension, ignoring case.
  Pass `extension` in lower case without a dot. `("sales.csv", "csv")` gives `sales`, while
  `("sales.csv", "xlsx")` keeps `sales.csv`. A name consisting only of the extension stays.

## Links { #links }

Load `pivotkit-core/link` when [sharing a view](../concepts/sharing.md) to defer loading fflate.
A link text starts with `1.`, followed by the JSON compressed with raw DEFLATE and encoded as
base64url. pivotkit-react uses the link profile above.

### `encodeViewLink(view)` and `decodeViewLink(text)`

Encoding returns a string. A non-object causes `INVALID_ARGUMENT`. Exceeding `LINK_LIMITS`
(`text` of 32,000 characters or `json` of 1,000,000 UTF-8 bytes) causes `LIMIT_EXCEEDED` with
`details.limit` set to `"link"`. The decoder checks the byte limit as it decompresses the data,
reading 1 KiB of input at a time.

Decoding never throws. It returns `{ view, issues }` with the object as encoded, or `view: null`
and a code from `LINK_ISSUE_CODES` (`linkEmpty`, `linkTooLong`, `notLink`, `linkDamaged`,
`linkTooLarge`, `notView` or `notJson`). Use `fromViewFile` to read the object.

### `readViewLink(hash, key?, { allowParams, limits })`

Decodes `#pivot=` or `#pivot-<key>=` and reads the result as a view file. Returns
`{ view, src, name, failed, issues }`. Without an id, `src` is `null`. Otherwise the host resolves
its opaque `id` with the viewer's rights. Only names listed in `allowParams` can appear in
`src.params`, none by default. The limits `srcParams` and `srcParamLength` apply. Omitted
parameters get issues. A missing entry gives `failed: "none"`, a bad link `"link"`, and a bad
file its `fromViewFile` code. Bad links never throw. Invalid limits throw `INVALID_OPTION` even
without a link.

The main entry also exports three helpers that work without fflate.

- `linkParam(key?)` gives `"pivot"` or `"pivot-<key>"`.
- `linkFragment(hash, key?)` gives the entry's link text or `null`.
- `withLinkFragment(url, key, text)` adds or replaces the entry, or removes it for `null`.
  The rest of the fragment stays byte for byte.

## Templates { #templates }

Import from `pivotkit-core/templates` where a host reads [named views](../concepts/templates.md).

### `parseTemplates(input)`

Reads a list or its JSON text. Entries can be view files, `{ name, view }` or named bare views.
Returns `{ templates, issues }`. Each template has a `name`, a raw `view` and optionally a
`description` and `source`. Names and descriptions lose control, direction and zero-width
characters. The view file limits apply to both.

`TEMPLATE_LIMITS.count` allows 500 entries. `TEMPLATE_LIMITS.text` allows 5,000,000 characters of JSON.
Objects count as their JSON. The parser reports issues without throwing. Missing names, unusable views, newer formats
or view versions and invalid JSON entries are skipped with an issue at `[i]`.

### `templatesFromSchema(doc, { schema })`

Reads `x-pivotkit-views` (`TEMPLATES_EXTENSION`), pivotkit's convention for OpenAPI and JSON
Schema. Uses `parseTemplates` on the document root or the selected `schema` in `components.schemas`
or `definitions`. The schema and the list can be local references (`$ref`). It follows them up to
`SCHEMA_CAPS.depth` and fetches nothing. A missing extension gives empty `templates` and `issues`.
Issue paths for individual entries start with `x-pivotkit-views[i]`. A non-object document or
unknown schema name causes `INVALID_ARGUMENT`.

## `CATALOG` { #catalog }

Build menus from the names a view accepts.

- **Fields and groups** use `columnTypes`, `deriveUnits`, `timelineUnits` and `cyclicUnits`.
- **Values** use `aggregators`, `commonAggregators`, `additiveAggregators`, `formats`, `showAs`,
  `showAsAlongAxis`, `additiveShowAs` and `conditionalTypes`.
- **Filters** use `filterTypes`, `filterFields` (field types per filter), `filterBlanks`, `textOps`,
  `textOn`, `matchCases`, `matchWhitespace`, `compareOps`, `comparePrecisions` and `topTies`.
  Relative dates use `relativeUnits`, `relativeDirections`, `relativeMaxCount` and `relativeAnchors`.
- **Display** uses `displayModes`, `chartTypes`, `chartValueLabels`, `chartLegends`, `chartAxisLabels`,
  `chartGroupLabels`, `chartLabelPositions`, `chartTooltips` and `chartZooms`.
