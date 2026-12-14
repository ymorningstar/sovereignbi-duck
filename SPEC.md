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

CSV columns (all required):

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
- No chart-building UI; the four panels are fixed and their SQL is the product.
- No CSV dialect editor; DuckDB's sniffer decides delimiter and header parsing.
- No authentication or multi-user state; everything is in memory in one tab.
- No server-side rendering.
