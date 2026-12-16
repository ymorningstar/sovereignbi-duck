# sovereignbi-duck

A bilingual business-intelligence workbench that runs a real SQL engine inside the browser tab. Upload a subscription export for four proof-backed panels, or drop in any CSV/Parquet table and profile it — columns, nulls, ranges, duplicates, distributions, and a read-only SQL console.

![License: MIT](https://img.shields.io/badge/license-MIT-success)
![CI](https://github.com/ymorningstar/sovereignbi-duck/actions/workflows/ci.yml/badge.svg)
![Local-first](https://img.shields.io/badge/local--first-100%25-success)
![DuckDB-WASM](https://img.shields.io/badge/DuckDB--WASM-1.32.0-blue)
![React](https://img.shields.io/badge/React-19.3-61dafb)
![English and Arabic UI](https://img.shields.io/badge/UI-English%20%7C%20Arabic-success)

![Live Demo](docs/demo.gif)

*Recorded from the running app: cohort dashboard → one-click Parquet profiling → status distribution → read-only SQL result → Arabic RTL.*

Upload a subscription export, filter by plan and cohort, read four panels, then export an audit bundle containing the exact SQL and SHA-256 hash behind each panel. Any other CSV or Parquet file switches the app into free exploration instead of failing the column contract. Neither path sends a byte off the machine, and there is no backend to trust.

## The trade cloud dashboards ask you to make

The usual path for a small finance or growth team is: export revenue data from the billing system, upload it to a hosted BI product, build a few charts, and hope the numbers stay explainable six weeks later. Three things get lost in that trade:

1. **The raw rows leave the building.** Customer cohorts and MRR by plan are commercially sensitive even when they are "just aggregates".
2. **The query disappears.** A chart builder hides the SQL, so when retention looks wrong nobody can tell whether the metric changed, the filter changed, or the data changed.
3. **Reproducibility is manual.** Re-checking last month's board number means rebuilding the same chart from memory.

sovereignbi-duck keeps the convenience of a dashboard and drops the upload. DuckDB compiled to WebAssembly runs in a worker inside the tab; the CSV is registered as a view in that worker; every panel is one visible SQL statement; and each result is canonicalised into a SHA-256 hash that can be replayed on demand.

## What the workbench answers

| Panel | Question it answers | Shape of the SQL |
| --- | --- | --- |
| KPI cards | Latest-month MRR, active accounts, churn, ARPU | one aggregate row over the latest `month` |
| MRR trend | How revenue moved across snapshot months | `SUM(mrr) GROUP BY month` |
| Plan mix | Which plans carry the latest month | `GROUP BY plan` after the latest-month filter |
| Cohort retention | What share of each acquisition cohort is still active per month | first-month join, `accounts / start_accounts` |

Two filters, plan and cohort, apply to all four panels. Values are read from the loaded data, escaped as SQL string literals (single quotes doubled), and re-validated before a query is built. The SQL for the current filter state is what appears in the proof cards and what replay re-executes.

## When the file is not a subscription export

Not every table is MRR by plan and cohort. Detection is automatic: if the file contains all six subscription columns the cohort workbench loads; otherwise the app profiles whatever is there instead of rejecting the upload.

Exploration mode answers the first ten minutes of questions about an unfamiliar export:

- **One-scan column profile.** Row count, column count, null cells, duplicate rows, then per column: DuckDB type, null count, distinct count, min/max range, and mean for numeric types — all from a single SQL statement whose text is disclosed under the distribution panel.
- **Distribution, numeric or categorical.** Numeric columns get a ten-bin histogram over the observed range; text, date, and boolean columns get a top-12 value table with share of rows. Pick any column from the dropdown.
- **A read-only SQL console.** One `SELECT` or `WITH` statement, no stacked statements, no DDL, no `COPY`/`EXPORT`/`PRAGMA`. Valid statements run against the same `data` view the profiler uses, and results appear as a table of their own.
- **The generic sample.** `orders-sample.parquet` ships with the build and loads from the header in one click: 48 order rows, 8 columns, including null revenues on cancelled orders, so null handling is visible rather than claimed.

The sample is deliberately an operations export (orders, regions, channels, statuses), not another subscription file, because the point of the mode is unfamiliar schemas. Column names are quoted with doubled quotes before they reach SQL; unusual identifiers therefore survive without becoming injection points. Date and timestamp bounds arrive from Arrow as epoch milliseconds and are rendered as `YYYY-MM-DD` rather than raw integers.

## The proof habit

Every panel stores four things:

- the exact SQL string sent to DuckDB;
- the row count;
- a fixed column projection (each panel declares its compared columns);
- a SHA-256 hash over the JSON-encoded projection, in a stable column order.

**Replay** re-runs the SQL, rebuilds the projection, hashes it again, and compares. `Match` means the current engine and data produce byte-identical compared rows. `Mismatch` means the query result changed, which in this app can only come from engine or data drift — the UI does not let anyone edit the SQL.

`Export audit JSON` writes the bundle below, which is the artefact to archive next to the CSV:

```json
{
  "source": "mena-subscriptions.csv",
  "filters": { "plan": "Growth", "cohort": "2025-02" },
  "exported_at": "2026-12-15T09:41:00.000Z",
  "proofs": [
    {
      "panel": "kpis",
      "sql": "WITH base AS (...) SELECT ...",
      "rowCount": 1,
      "sha256": "d60c5b0de19c..."
    }
  ]
}
```

The hash is not a signature and not a blockchain. It is a cheap, deterministic fingerprint that makes silent drift visible.

## Dataset contract

One row is one aggregate cell: a plan, inside a cohort, in a snapshot month.

| Column | Type | Meaning |
| --- | --- | --- |
| `month` | text, `YYYY-MM` | snapshot month |
| `cohort` | text, `YYYY-MM` | acquisition cohort |
| `plan` | text | plan name |
| `accounts` | integer | active accounts in that month |
| `mrr` | number | monthly recurring revenue in USD |
| `churned_accounts` | integer | accounts lost in that month |

All six columns are required **for the cohort workbench**. If any is missing, the same file still loads — the app simply switches to free exploration, where no column contract applies beyond being readable by DuckDB's CSV sniffer or its Parquet reader. Column names stay English because they are the file contract; the interface, labels, numbers, and direction switch between English and Arabic.

A 171-row example ships at `examples/mena-subscriptions.csv` (three plans, six cohorts, twelve months). A second, non-cohort fixture ships at `public/samples/orders-sample.parquet` (48 orders, 8 columns, null revenue for cancelled orders) and is reachable from the header button. The in-app demo is generated deterministically in TypeScript with different totals; it is synthetic and labelled as such in the UI.

**Churn definition:** `churned_accounts / accounts` within the latest snapshot month. It is not annualised and not logo churn against a prior period. The UI repeats this definition next to the number.

## Quickstart

Requires Node.js 22.12 or newer (tested on 24.11).

Windows PowerShell:

```powershell
git clone https://github.com/ymorningstar/sovereignbi-duck.git
cd sovereignbi-duck
npm ci
npm run dev
```

macOS / Linux:

```bash
git clone https://github.com/ymorningstar/sovereignbi-duck.git
cd sovereignbi-duck
npm ci
npm run dev
```

Open the printed localhost URL. The demo dashboard loads on its own; use **Upload CSV or Parquet** for your own file, open `examples/mena-subscriptions.csv` from the clone to exercise cohort mode, or press **Explore sample table** to profile the shipped Parquet fixture without downloading anything.

Production build:

```bash
npm run build
npm run preview
```

`dist/` is a static site. `npm run preview` is what the benchmarks used; any static file server will serve the same files. There is no Docker image because there is no server component to containerise, and no environment variables to configure.

### Windows download without Node.js

Tagged builds publish `sovereignbi-duck-<version>-windows-x64.zip` under
[Releases](https://github.com/ymorningstar/sovereignbi-duck/releases/latest). Unzip it and
double-click `start.cmd`: a loopback-only server starts on `127.0.0.1:4173` and opens the
workbench in your default browser. The ZIP embeds a Node.js runtime, so the machine needs
no Node install, but it is a portable launcher, not an installer, and it is unsigned, so
SmartScreen may warn once. Before publishing, CI starts the packaged launcher, fetches the
page and the 39 MB DuckDB module over loopback, and confirms that `..%2F` traversal returns
403. Check the archive against `SHA256SUMS.txt`.

## Configuration

There is no config file and there are no secrets. The knobs are in the browser:

| Setting | Where | Default | Effect |
| --- | --- | --- | --- |
| Language | toggle in the header, `?lang=ar`, or `localStorage["sovereignbi.language"]` | `en` | UI strings, number/month formatting, `dir="ltr"` or `dir="rtl"` |
| Upload format | file picker or header buttons | `.csv`, `.parquet` | other extensions are rejected before any bytes are read |
| Upload limit | `MAX_FILE_BYTES` in `src/engine.ts` | 64 MB | larger CSV or Parquet files are rejected with an explanatory error |
| Exploration console | text area in the Free SQL panel | read-only `SELECT`/`WITH` | writes, DDL, `COPY`, `EXPORT`, `PRAGMA`, and stacked statements are refused client-side |
| Worker bundle | `src/engine.ts` imports | local `duckdb-mvp.wasm` and worker JS | assets are bundled with the app, never fetched from a CDN |

The language choice is stored locally and wins over `?lang`; the URL parameter is the fallback for a first visit. Storage failures (private mode, disabled storage) are caught and the session continues.

## Three ways teams actually use it

### 1. A board pack that can be re-checked next quarter

Export the monthly subscription aggregates from the billing system, open the workbench, upload the file, and set the plan/cohort filters the board cares about. Export the audit JSON and archive it next to the CSV in the finance folder.

When someone asks in three months why the number moved, re-upload the same CSV, apply the same filters, and press **Replay all**. A match says the query and engine reproduce the archived hashes; a mismatch narrows the investigation to the data or the engine version instead of the chart.

### 2. Cohort QA before an investor update

Set the plan filter to the plan under review and the cohort filter to the acquisition month being discussed. Read the retention row for that cohort across months, then switch to "all plans" to see whether the shape is plan-specific or company-wide.

Because the retention SQL is visible, the definition is auditable: accounts in a cohort-month divided by that cohort's first-month accounts, with the first month joined from the same filtered view.

### 3. An Arabic review without a second spreadsheet

Toggle the header control to Arabic. The layout mirrors to RTL, labels and Intl-formatted currency/percent values switch locale, and the table direction follows. The underlying column names and SQL stay English, which is deliberate: the file contract and the query are the shared artefact, not the translation.

Screenshot both directions for a handover, and attach the audit JSON so the receiving team can reproduce the same state.

### 4. A ten-minute profile of an unfamiliar export

A supplier sends a 250 MB Parquet dump, or an internal team exports an order log nobody has documented. Drop it in: the app detects that no subscription columns exist and profiles every column in one scan. The null count tells you which statuses carry missing revenue; the distinct count exposes statuses and channels; the histogram shows a plausible order-value range.

Then type a question in SQL — `SELECT status, COUNT(*) AS orders, ROUND(AVG(revenue_usd), 2) AS avg FROM data GROUP BY 1 ORDER BY orders DESC` — and compare it with the profiler's numbers. Both the profile query and the console query are visible, so the definitions stay inspectable. When the schema is understood, aggregate it upstream into the six-column contract and switch back to the proof-backed dashboard.

## How the pieces fit

```mermaid
flowchart LR
  CSV[Local CSV or Parquet] -->|file input| UI[React shell]
  UI -->|registerFile + SQL| W[Web Worker]
  W --> DB[DuckDB-WASM 1.32<br/>MVP bundle, single thread]
  DB -->|Arrow result rows| W
  W -->|rows| UI
  UI -->|six subscription columns?| M{Mode}
  M -->|yes| P[Four cohort panels]
  P -->|canonical projection| H[SHA-256 proof per panel]
  H -->|Replay re-runs SQL| W
  P -->|Export audit JSON| FILE[sovereignbi-audit.json]
  M -->|no| E[Profile, distribution,<br/>read-only SQL console]
```

No request carries the dataset off the machine. The worker and WASM binary are imported from the app bundle with `?url`, loaded through an `importScripts` shim, and resolved to absolute URLs so the worker can start from a blob without a network dependency.

```text
src/
  analytics.ts        panel ids, column contract, escaped filter SQL, query builder, canonical hashing
  explore.ts          mode detection, profiling/histogram/top-values SQL, alias readers, read-only guard
  demo.ts             deterministic synthetic subscriptions used by "Reset demo"
  engine.ts           DuckDB-WASM worker lifecycle, CSV/Parquet registration, mode-agnostic data view
  format.ts           Intl currency/percent/count/month formatting for en-US and ar-EG
  i18n.ts             English and Arabic dictionaries, language resolution and persistence helper
  charts.ts           pure geometry: nice axis ticks, line paths, bar fractions, retention matrix
  components/Charts.tsx  SVG trend, plan bars, cohort heatmap, hidden data table for screen readers
  App.tsx             dashboard/exploration state, filters, proofs, replay, audit export, SQL console
  styles.css          editorial light theme, logical properties for RTL
  explore.test.ts     31 tests over detection, generated SQL, readers, date display, guard
examples/
  mena-subscriptions.csv   171-row cohort fixture
public/samples/
  orders-sample.csv        48-row non-cohort fixture (source)
  orders-sample.parquet    the same table in Parquet, served to the one-click demo
benchmarks/
  generate-benchmark-csv.mjs  deterministic 72k-row aggregate export
  RESULTS.md                  measured numbers and method
```

## Measured behaviour

Full method and environment are in [`benchmarks/RESULTS.md`](benchmarks/RESULTS.md). The short version, measured in Chromium 156 on Windows 11 against the production build:

| Scenario | Result |
| --- | --- |
| Build | 163 modules, 1.18 s (run after tests, warm disk cache) |
| Tests | 80 tests in 6 files, 636 ms |
| Bundle | 448.22 kB app JS (124.59 kB gzip), 10.29 kB CSS (2.86 kB gzip) + 39.36 MB WASM (8.86 MB gzip) |
| First KPI after reload | 8.61 s cold, 8.52 s with a warm HTTP cache |
| Demo 171 rows: filter + four proofs | 168 ms |
| Demo 171 rows: replay all proofs | 182 ms |
| Explore sample (48-row Parquet): click to profile + distribution | 123 ms, engine already instantiated |
| 72,000-row, 2.58 MB export: upload to first render | 4.42 s |
| 72,000 rows: filtered re-query, warm | 1.06 s - 1.17 s |
| 72,000 rows: replay all proofs | 1.06 s |

The WASM compile dominates startup, and the numbers say so instead of hiding it.

## Where it stops

- **First KPI is slow.** Around eight seconds on this machine, because a 39 MB analytical engine has to be compiled. The shell paints earlier, but this is not a lightweight chart library and the README will not pretend otherwise.
- **The dashboard contract is aggregate exports.** One row per plan/cohort/month cell for the four proof-backed panels. Raw per-account exports belong in exploration mode, and both paths cap uploads at 64 MB rather than pretending to be a warehouse.
- **Single-thread MVP bundle.** The multithreaded and exception-handling DuckDB bundles are not wired up, so large scans use one worker thread.
- **No persistence or accounts.** Reloading the tab loses the uploaded file and the proof state; export the audit JSON and keep the CSV if you need to reproduce a session.
- **The console is read-only and unsaved.** One `SELECT`/`WITH` statement at a time; queries are not persisted, results cannot be downloaded, and a `SELECT *` over a huge table will render every returned row until the tab slows down. It is a first-look tool, not a notebook.
- **The profiler is descriptive.** Nulls, distinct values, ranges, means, and ten equal-width bins do not test hypotheses or choose bins statistically; outliers stretch the histogram because the range is min/max, not percentile-based.
- **Exploration profiles the file as parsed.** DuckDB's sniffer may infer a column as VARCHAR where a typed source would have used a date; the profile reports the inferred type, which is the type the queries actually see.
- **No scheduled refresh or alerts.** It is a workbench, not a monitoring service.
- **Arabic covers the interface, not the file.** Column names and SQL remain English by design.
- **CSV dialect is DuckDB's sniffer.** Delimiters and headers are inferred; unusual encodings may need fixing upstream.
- **No print/PDF layout.** Screenshots and the JSON export are the handover path.

## FAQ

**Does anything leave the browser?**
No dataset request is made. The app fetches its own bundled JS/WASM assets, then every query runs in the tab's worker. You can confirm with the browser network panel while uploading a CSV.

**Why DuckDB instead of JavaScript aggregation?**
SQL is the artefact this project is built around. Keeping a real analytical engine means the query in the proof card is the query that produced the number, including joins and window logic that would otherwise be reimplemented by hand.

**What does a mismatch actually mean?**
The replayed query produced a different canonical projection from the one hashed at render time. Since the SQL and filters are fixed for that proof, that points to a changed engine bundle or changed underlying view — the case the proof exists to surface.

**Can I use my own schema?**
Yes, in exploration mode: any CSV or Parquet table loads and is profiled with no column contract. The four proof-backed panels are the part that assumes the six subscription columns; to get those panels for a different schema, map the export in `src/analytics.ts` or aggregate upstream to the contract.

**Does exploration work offline?**
The sample ships in the build and both CSV and Parquet are parsed locally, so after the app itself has loaded there is no network request for either mode. The Parquet demo fetches its file from the same static origin that served the app, not from a third party.

**Is the Arabic layout a translation layer or RTL?**
Both. The dictionary switches strings, `document.documentElement.dir` switches direction, and the CSS uses logical properties so cards and chart axes mirror. Numbers and months use `Intl` with `ar-EG`.

## Verify it yourself

```bash
npm ci
npm run typecheck
npm test
npm run build
```

Then `npm run preview`, upload `examples/mena-subscriptions.csv`, and press **Replay all**; all four proof badges should read `Match`. Press **Explore sample table** to check the other mode: the Parquet fixture should profile to 48 rows, 8 columns, 15 null cells, 0 duplicate rows, and status top values delivered 21 / cancelled 10 / returned 10 / shipped 7. The CI workflow repeats typecheck, tests, build, and additionally asserts that the DuckDB WASM and worker are present in `dist/assets` and that the app bundle contains no CDN references.

## License

MIT © Youssif Abdelfattah
