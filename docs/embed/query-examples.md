---
title: Query the playground's data sources
description: Use JavaScript or PowerShell to query five public data sets and turn the responses into rows for a pivot report.
---

# Query the playground's data sources

The exercises in [Learn with real data](../learn.md) use snapshots. These examples query the
same sources directly. A live answer can differ from the snapshot.

The JavaScript examples import the request and the mapping from
[`sources.js`](https://github.com/eizedev/pivotkit/blob/main/examples/playground/data/sources.js), a
plain module without dependencies. Save it next to your script, or paste the functions shown under
each example.

The examples were run against the live services on 2026-11-07 (PowerShell 7.6). All five services
send `Access-Control-Allow-Origin: *`, so `fetch` works from a page in the browser too.

## Weather in Berlin { #weather }

```text
https://archive-api.open-meteo.com/v1/archive?latitude=52.52&longitude=13.41&start_date=2025-07-01&end_date=2025-07-31&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,sunshine_duration&timezone=auto
```

- Key: none for non-commercial use. A commercial product needs Open-Meteo's paid plan. See the
  [terms](https://open-meteo.com/en/terms).
- Limits: 600 calls a minute, 5,000 an hour, 10,000 a day. A request of more than two weeks or more
  than 10 variables counts as several calls.
- [Credit Open-Meteo and its data sources](../learn.md#query-it-live).

=== "JavaScript (browser or Node)"

    ```js
    import { WEATHER, weatherUrl, weatherRows } from "./sources.js";

    const berlin = WEATHER.cities.find((c) => c.city === "Berlin");
    const response = await (await fetch(weatherUrl(berlin, "2025-07-01", "2025-07-31"))).json();
    const rows = weatherRows(berlin, response);   // 31 rows for <PivotReport data={rows}>
    ```

=== "PowerShell"

    ```powershell
    $weather = Invoke-RestMethod 'https://archive-api.open-meteo.com/v1/archive?latitude=52.52&longitude=13.41&start_date=2025-07-01&end_date=2025-07-31&daily=temperature_2m_max,temperature_2m_min,temperature_2m_mean,precipitation_sum,sunshine_duration&timezone=auto'
    $weather.daily.time.Count   # 31
    ```

    Hand the response to the page as JSON (`$weather | ConvertTo-Json -Depth 5`). Turn it into rows
    there with `weatherRows`, the mapping below.

```js
--8<-- "sources.js:weather"
```

## Population by country { #countries }

```text
https://api.worldbank.org/v2/country?format=json&per_page=400
https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&date=2024&per_page=20000
```

- Key: none. No rate limit is documented. Send one request per indicator, not one per country.
- Licence: CC BY 4.0. Name "World Bank, World Development Indicators" with the data.
- The other two indicators: `NY.GDP.MKTP.CD` (GDP, current US$) and `EN.GHG.CO2.MT.CE.AR5` (CO2).

=== "JavaScript (browser or Node)"

    ```js
    import { countriesUrl, indicatorUrl, countryRows } from "./sources.js";

    const countries = await (await fetch(countriesUrl)).json();
    const population = await (await fetch(indicatorUrl("SP.POP.TOTL", "2024"))).json();
    const rows = countryRows(countries, { Population: population });   // 217 rows
    ```

=== "PowerShell"

    ```powershell
    $countries = Invoke-RestMethod 'https://api.worldbank.org/v2/country?format=json&per_page=400'
    $population = Invoke-RestMethod 'https://api.worldbank.org/v2/country/all/indicator/SP.POP.TOTL?format=json&date=2024&per_page=20000'
    $population[1].Count   # 266, aggregates included; countryRows leaves them out
    ```

```js
--8<-- "sources.js:countries"
```

## Earthquakes of magnitude 6 or more { #earthquakes }

```text
https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2025-07-28&endtime=2025-08-04&minmagnitude=6&eventtype=earthquake&orderby=time-asc
```

- Key: none. At most 20,000 events per request. For live dashboards, USGS asks you to use its
  [real-time feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php).
- Licence: public domain. USGS asks for the credit "U.S. Geological Survey".

=== "JavaScript (browser or Node)"

    ```js
    import { earthquakesUrl, earthquakeRows } from "./sources.js";

    const response = await (await fetch(earthquakesUrl({ start: "2025-07-28", end: "2025-08-04", minMagnitude: 6 }))).json();
    const rows = earthquakeRows(response);
    ```

=== "PowerShell"

    ```powershell
    $quakes = Invoke-RestMethod 'https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&starttime=2025-07-28&endtime=2025-08-04&minmagnitude=6&eventtype=earthquake&orderby=time-asc'
    $quakes.features.Count
    ```

```js
--8<-- "sources.js:earthquakes"
```

## Nobel laureates { #nobel-laureates }

```text
https://api.nobelprize.org/2.1/laureates?offset=0&limit=5&sort=asc
```

- Key: none. No rate limit is documented. The terms ask you to keep the load low and cache the
  data.
- Licence: CC0. The terms ask you not to alter the data in a misleading way. They also ask you not
  to use Nobel Prize Outreach's name or logo as an endorsement. They encourage you to name the
  source.

=== "JavaScript (browser or Node)"

    ```js
    import { nobelUrl, nobelRows } from "./sources.js";

    const page = await (await fetch(nobelUrl(0, 5))).json();   // page.meta.count: all laureates
    const rows = nobelRows(page.laureates);
    ```

=== "PowerShell"

    ```powershell
    $nobel = Invoke-RestMethod 'https://api.nobelprize.org/2.1/laureates?offset=0&limit=5&sort=asc'
    $nobel.meta.count
    ```

```js
--8<-- "sources.js:nobel"
```

## Software end of life { #software-end-of-life }

```text
https://endoflife.date/api/v1/products/python
https://endoflife.date/api/v1/products/full
```

- Key: none. No rate limit is documented. When a client asks too often, the API answers
  `429 Too Many Requests` with a `Retry-After` header. It supports `304 Not Modified` for caching.
  See the [API documentation](https://endoflife.date/docs/api/v1/). The API is marked beta.
- `products/full` returns every product with every release cycle in one response (about 3 MB).
  `products/{product}` returns one product.
- Licence: MIT. Keep the copyright notice "Copyright 2020 endoflife.date contributors" and the
  licence text with copies of the data. The playground shows the notice and links the licence.

=== "JavaScript (browser or Node)"

    ```js
    import { endoflifeRows } from "./sources.js";

    const response = await (await fetch("https://endoflife.date/api/v1/products/python")).json();
    // one product: its result is the product, not a list
    const rows = endoflifeRows({ ...response, result: [response.result] });
    ```

=== "PowerShell"

    ```powershell
    $eol = Invoke-RestMethod 'https://endoflife.date/api/v1/products/python'
    $eol.result.releases | Select-Object name, releaseDate, eolFrom, isEol, isLts
    ```

    `eolFrom` is a date, or empty when it is not known. `isEol` is always `True` or `False`. The
    dates stay text.

```js
--8<-- "sources.js:endoflife"
```
