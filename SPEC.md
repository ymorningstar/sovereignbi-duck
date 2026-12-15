# SPEC — sovereignbi-duck

**A zero-upload, bilingual business-intelligence workbench that runs entirely on DuckDB-WASM
and keeps a replayable SQL proof for every number it shows.**

## Problem

Small teams routinely paste revenue CSVs into cloud dashboards. That sends customer
cohorts and billing data to a third party, and the dashboard usually hides the query
behind a chart builder. When a number looks wrong, nobody can reproduce it.

sovereignbi-duck takes the opposite stance:

- the CSV is registered as a virtual file in DuckDB-WASM inside the tab;
- every panel is backed by a visible SQL query;
- each query result gets a SHA-256 hash and a **replay** action that re-runs the SQL and
  compares hashes;
- the interface switches between English (LTR) and Arabic (RTL) at runtime.

## Dataset contract

The cohort workbench requires these CSV columns (or their Parquet equivalents):

| Column | Type | Meaning |
| --- | --- | --- |
| `month` | TEXT `YYYY-MM` | snapshot month |
| `cohort` | TEXT `YYYY-MM` | acquisition cohort |
| `plan` | TEXT | plan name |
| `accounts` | INTEGER | active accounts in that month |
| `mrr` | DOUBLE | monthly recurring revenue in USD |
| `churned_accounts` | INTEGER | accounts lost in that month |

The demo dataset is generated deterministically in TypeScript: six monthly cohorts
(2025-01 through 2025-06), three plans, twelve snapshot months. It is synthetic and the
README says so; it exists to exercise the SQL paths, not to model a real company.

Any other CSV or Parquet table (up to 64 MB) loads without this contract and switches to
free exploration. Mode detection is automatic: `datasetMode` checks that all six required
columns are present, and the app never rejects a readable file solely for missing them.

## Panels and SQL

Every panel is one SQL query over the view `subscriptions`.

1. **KPIs** — latest month MRR, active accounts, churn rate, ARPU.
2. **MRR trend** — `SUM(mrr)` grouped by month.
3. **Plan mix** — latest month MRR and accounts grouped by plan.
4. **Cohort retention** — accounts in a cohort-month divided by that cohort's first-month
   accounts, expressed as a percentage.

Filters (plan, cohort) are injected as escaped SQL string literals, never concatenated
raw. Filter values come from the loaded data and are re-validated before use.

Churn is defined in this project as `churned_accounts / accounts` within the latest
month, not annualized and not logo churn over a prior period. The definition is part of
the fixture contract and appears in the UI.

## Free exploration mode

- **Registration.** CSV is registered as text and read with
  `read_csv_auto(..., sample_size = 20480)`; Parquet is registered as a binary buffer and
  read with `read_parquet`. Both become the view `data`. The cohort view `subscriptions`
  is an alias over `data`, so the existing panel SQL is unchanged.
- **Profiling.** One scan returns `COUNT(*)`, null counts, distinct counts, MIN/MAX, and
  AVG per numeric column, with positional aliases (`c0_nulls`, `c1_mean`) so arbitrary
  column names cannot collide.
- **Duplicates.** `COUNT(*)` minus the count of `SELECT DISTINCT *` over `data`.
- **Distribution.** Numeric columns get ten equal-width bins (constant columns land in
  bucket 0); everything else gets a top-12 value table grouped on a VARCHAR cast.
- **Console.** One read-only `SELECT` or `WITH` statement. A lexical guard strips comments,
  rejects semicolons inside the body, non-SELECT starters, and DDL/DML/`COPY`/`EXPORT`/
  `PRAGMA` verbs. The guard is a UX boundary, not a security boundary: DuckDB-WASM is
  in-memory and single-tab.
- **Display.** Column names are quote-escaped (`"` doubled). Arrow DATE/TIMESTAMP values
  are epoch milliseconds and are formatted to `YYYY-MM-DD` / `YYYY-MM-DD HH:MM:SS` for
  display; numbers stay raw elsewhere.

## SQL proofs

For each panel the app stores:

- the exact SQL string;
- the row count;
- the canonical row projection (column order fixed per panel, JSON-encoded);
- a SHA-256 hash of that projection.

**Replay** re-runs the SQL, recomputes the hash, and reports match or mismatch. This
makes a regression in the SQL or the engine visible without trusting the chart.

## Bilingual behaviour

- UI strings live in one dictionary with `en` and `ar` entries; the language toggle does
  not reload the page.
- `document.documentElement.dir` flips between `ltr` and `rtl`; layout uses logical CSS
  properties so cards and charts mirror.
- Numbers and months are formatted with `Intl` for the active locale.
- The chosen language persists in `localStorage`, with `?lang=ar` as the first-visit fallback.
- Arabic translations are provided for the interface; the dataset column names stay
  English because that is the CSV contract.

## Non-goals

- No scheduled refresh, persistence, or accounts.
- No chart-building UI; the four cohort panels are fixed and their SQL is the product.
- The exploration console does not save queries, chart results, or export rows; it is a
  first-look tool. Results are not capped, so a very large unrestricted `SELECT *` can
  render slowly.
- No statistical inference beyond descriptive profiling (no bin optimization, no
  hypothesis tests).
- No CSV dialect editor; DuckDB's sniffer decides delimiter and header parsing.
- No authentication or multi-user state; everything is in memory in one tab.
- No server-side rendering.
