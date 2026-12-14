export type PanelId = "kpis" | "trend" | "plans" | "retention";

export interface Filters {
  plan: string | null;
  cohort: string | null;
}

export const REQUIRED_COLUMNS = [
  "month",
  "cohort",
  "plan",
  "accounts",
  "mrr",
  "churned_accounts",
] as const;

export const PANEL_COLUMNS: Record<PanelId, readonly string[]> = {
  kpis: ["mrr", "accounts", "churn_pct", "arpu"],
  trend: ["month", "mrr"],
  plans: ["plan", "mrr", "accounts"],
  retention: ["cohort", "month", "accounts", "start_accounts", "retention_pct"],
};

export const PANEL_IDS: readonly PanelId[] = ["kpis", "trend", "plans", "retention"];

export function sqlLiteral(value: string): string {
  if (typeof value !== "string" || value.trim() === "") {
    throw new Error("Filter values must be non-empty strings.");
  }
  if (value.includes("\u0000")) {
    throw new Error("Filter values may not contain NUL bytes.");
  }
  return `'${value.replaceAll("'", "''")}'`;
}

export function normalizeFilters(filters: Partial<Filters> | undefined): Filters {
  const plan = filters?.plan ?? null;
  const cohort = filters?.cohort ?? null;
  for (const value of [plan, cohort]) {
    if (value !== null && (typeof value !== "string" || value.includes("\u0000"))) {
      throw new Error("Filters must be strings or null.");
    }
  }
  return { plan: plan || null, cohort: cohort || null };
}

export function whereClause(filters: Partial<Filters> | undefined): string {
  const normalized = normalizeFilters(filters);
  const clauses: string[] = [];
  if (normalized.plan) clauses.push(`plan = ${sqlLiteral(normalized.plan)}`);
  if (normalized.cohort) clauses.push(`cohort = ${sqlLiteral(normalized.cohort)}`);
  return clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
}

export function buildQueries(filters: Partial<Filters> | undefined): Record<PanelId, string> {
  const where = whereClause(filters);
  const base = where
    ? `base AS (SELECT * FROM subscriptions ${where})`
    : "base AS (SELECT * FROM subscriptions)";
  return {
    kpis: [
      `WITH ${base},`,
      "latest AS (SELECT MAX(month) AS month FROM base)",
      "SELECT",
      "  COALESCE(ROUND(SUM(base.mrr), 2), 0) AS mrr,",
      "  COALESCE(SUM(base.accounts), 0) AS accounts,",
      "  COALESCE(ROUND(SUM(base.churned_accounts) * 100.0 / NULLIF(SUM(base.accounts), 0), 2), 0) AS churn_pct,",
      "  COALESCE(ROUND(SUM(base.mrr) * 1.0 / NULLIF(SUM(base.accounts), 0), 2), 0) AS arpu",
      "FROM base, latest",
      "WHERE base.month = latest.month",
    ].join("\n"),
    trend: [
      `WITH ${base}`,
      "SELECT month, ROUND(SUM(mrr), 2) AS mrr",
      "FROM base",
      "GROUP BY month",
      "ORDER BY month",
    ].join("\n"),
    plans: [
      `WITH ${base},`,
      "latest AS (SELECT MAX(month) AS month FROM base)",
      "SELECT plan, ROUND(SUM(base.mrr), 2) AS mrr, SUM(base.accounts) AS accounts",
      "FROM base, latest",
      "WHERE base.month = latest.month",
      "GROUP BY plan",
      "ORDER BY mrr DESC, plan",
    ].join("\n"),
    retention: [
      `WITH ${base},`,
      "first AS (",
      "  SELECT cohort, SUM(accounts) AS start_accounts",
      "  FROM base WHERE month = cohort GROUP BY cohort",
      "),",
      "grid AS (",
      "  SELECT cohort, month, SUM(accounts) AS accounts",
      "  FROM base GROUP BY cohort, month",
      ")",
      "SELECT",
      "  g.cohort, g.month, g.accounts, f.start_accounts,",
      "  ROUND(g.accounts * 100.0 / NULLIF(f.start_accounts, 0), 1) AS retention_pct",
      "FROM grid g JOIN first f ON g.cohort = f.cohort",
      "ORDER BY g.cohort, g.month",
    ].join("\n"),
  };
}

export function asNumber(value: unknown): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "bigint") return Number(value);
  if (typeof value === "string" && value.trim() !== "" && Number.isFinite(Number(value))) {
    return Number(value);
  }
  return 0;
}

export function canonicalRows(
  rows: readonly Record<string, unknown>[],
  columns: readonly string[],
): string {
  return JSON.stringify(rows.map((row) => columns.map((column) => row[column] ?? null)));
}

export async function sha256Hex(text: string): Promise<string> {
  if (globalThis.crypto?.subtle === undefined) {
    throw new Error("Web Crypto is unavailable; serve the app over HTTPS or localhost.");
  }
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, "0"))
    .join("");
}

export interface Proof {
  panel: PanelId;
  sql: string;
  rowCount: number;
  hash: string;
}

export async function buildProof(
  panel: PanelId,
  sql: string,
  rows: readonly Record<string, unknown>[],
): Promise<Proof> {
  const hash = await sha256Hex(canonicalRows(rows, PANEL_COLUMNS[panel]));
  return { panel, sql, rowCount: rows.length, hash };
}
