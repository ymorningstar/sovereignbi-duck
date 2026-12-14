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
| `npm run build` | 162 modules transformed, 1.44 s |
| App JS | 434.59 kB (120.61 kB gzip) |
| CSS | 8.24 kB (2.51 kB gzip) |
| DuckDB worker | 844.64 kB |
| DuckDB WASM | 39,362.65 kB (8,863.96 kB gzip) |
| `npm test` | 5 files, 49 tests, 620 ms |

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
