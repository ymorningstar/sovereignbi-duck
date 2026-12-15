# Measured behaviour

All numbers below were produced by actually running the app in a Chromium tab on this
machine. Nothing here is estimated, and no number is averaged: each is a single wall-clock
measurement from a warm browser tab. Re-run them yourself with the commands at the bottom.

## Environment

| Component | Version |
| --- | --- |
| OS | Windows 11 Pro, build 26300 |
| Browser | Chromium 156 (Electron 45.7 shell) |
| Node.js / npm | 24.11.0 / 11.7.0 |
| Vite | 8.4.3 |
| React / TypeScript | 19.3.1 / 5.9.3 |
| DuckDB-WASM | 1.32.0, MVP bundle, single-threaded |

## Build and test

| Check | Result |
| --- | --- |
| `npm run build` | 163 modules transformed, 880 ms |
| App JS | 448.04 kB (124.53 kB gzip) |
| CSS | 10.29 kB (2.86 kB gzip) |
| DuckDB worker | 844.64 kB |
| DuckDB WASM | 39,362.65 kB (8,863.96 kB gzip) |
| `npm test` | 6 files, 80 tests, 526 ms |

The build figure above is the post-test run with a warm disk cache.

The WASM binary dominates the bundle. That is the price of running a real analytical
database in the tab instead of calling an API.

## Dashboard startup

Measured from `location.reload()` until the first KPI card painted, against the
production preview server (`npm run preview`) on localhost:

| Run | Time to first KPI |
| --- | --- |
| First load after build | 8.61 s |
| Reload with HTTP cache warm | 8.52 s |

The WASM compile and engine instantiation dominate; a warm HTTP cache does not remove
it. The shell paints immediately and the status line reports what the engine is doing,
but the first number is roughly eight seconds away on this machine. Treat that as the
main interaction cost of the approach.

## Demo dataset (171 rows)

Filter set to `Growth` + cohort `2025-02`, timing from Apply click until the four KPI
values and all four SQL proofs updated:

| Action | Time |
| --- | --- |
| Four panel queries + proof hashes + render | 168 ms |
| Replay all four SQL proofs | 182 ms |

Loading the shipped `examples/mena-subscriptions.csv` (171 rows, 2.6 kB) and rendering
it: 506 ms.

## Exploration mode (48-row Parquet fixture)

With the engine already instantiated (the cohort demo had rendered), pressing **Explore
sample table** fetched the bundled `samples/orders-sample.parquet`, registered it, ran the
profile scan and duplicate check, then the default histogram:

| Action | Time |
| --- | --- |
| Click to profile + first distribution rendered | 123 ms |
| Profile result | 48 rows, 8 columns, 15 null cells, 0 duplicate rows |
| Status top values | delivered 21, cancelled 10, returned 10, shipped 7 |

Switching the distribution column re-runs only that column's histogram or top-values
query; it was not separately timed beyond the interaction staying visually instant.
The console query `SELECT status, COUNT(*) AS orders, ROUND(AVG(revenue_usd), 2) AS
avg_revenue FROM data WHERE revenue_usd IS NOT NULL GROUP BY 1 ORDER BY orders DESC`
returned 3 rows (cancelled orders have null revenue): delivered 21 / 193.13, returned
10 / 149.30, shipped 7 / 80.36.

## Aggregate export at scale (72,000 rows, 2.58 MB)

Generated with `benchmarks/generate-benchmark-csv.mjs`: 60 months x 60 cohorts x 20
plans, one row per cell, matching the CSV contract. Uploaded through the real file input
in the running app.

| Action | Time |
| --- | --- |
| Upload, register in DuckDB, four queries, first render | 4.42 s |
| Filter (new plan, same cohort), first time after load | 1.98 s |
| Filter (warm, subsequent plans) | 1.06 s, 1.17 s |
| Replay all four SQL proofs | 1.06 s |

The KPI panel returns one row regardless of input size, but the retention panel returns
one row per cohort-month cell (3,600 here), so Arrow transfer and the React table grow
with the grid. The 72k upload was measured against `npm run dev` because the production
preview does not serve the generated fixture; the SQL and worker are identical, only
asset serving differs.

## What these numbers do not say

- No multi-run averages, confidence intervals, or cross-machine comparison.
- No mobile device testing. The layout is responsive but has not been profiled on a
  phone.
- No claim that 1M rows is comfortable: the contract is aggregate cohort exports, and
  the app caps uploads at 64 MB. A raw per-account export should be aggregated first.
- Exploration mode was measured only on the 48-row bundled fixture, not on a 64 MB
  Parquet file. The profiler issues one full scan, so cost grows with rows; the number
  above is a small-file interaction time, not a scale claim.
- Free SQL results are not truncated in the UI, so render cost for a large unrestricted
  result was not measured and is not bounded by the app.
- The worker bundle is the MVP single-thread build; the exception-handling and
  multithreaded bundles were not benchmarked.

## Reproducing

```bash
npm ci
npm run build
npm test
npm run preview
```

For the 72k fixture, generate it and serve it from any static origin that allows CORS
(or copy it into `public/` while the dev server runs):

```bash
node benchmarks/generate-benchmark-csv.mjs
```

Then upload `benchmarks/tmp/cohorts-72k.csv` through the file input and read timings in
the browser's performance panel. The generator is deterministic, so the row count and
contents are identical on every run.
