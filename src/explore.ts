/** Pure helpers for free exploration of any CSV/Parquet table. */

import { REQUIRED_COLUMNS } from "./analytics";

export type DatasetMode = "cohort" | "explore";

export interface ColumnProfile {
  column: string;
  type: string;
  nulls: number;
  distinct: number;
  min: unknown;
  max: unknown;
  mean: number | null;
}

export interface DistributionBin {
  bucket: number;
  count: number;
  min: unknown;
  max: unknown;
}

export interface TopValue {
  value: string;
  count: number;
}

export function datasetMode(columns: readonly string[]): DatasetMode {
  const present = new Set(columns);
  return REQUIRED_COLUMNS.every((column) => present.has(column)) ? "cohort" : "explore";
}

export function isNumericType(type: string): boolean {
  return /(INT|DOUBLE|FLOAT|REAL|DECIMAL|NUMERIC|HUGEINT)/i.test(type);
}

export function quoteIdentifier(name: string): string {
  if (typeof name !== "string" || name.trim() === "") {
    throw new Error("Column names must be non-empty strings.");
  }
  if (name.includes("\u0000")) {
    throw new Error("Column names may not contain NUL bytes.");
  }
  return `"${name.replaceAll('"', '""')}"`;
}

function requireColumns(columns: readonly string[]): void {
  if (columns.length === 0) {
    throw new Error("At least one column is required.");
  }
  const seen = new Set<string>();
  for (const column of columns) {
    quoteIdentifier(column);
    if (seen.has(column)) {
      throw new Error(`Column "${column}" appears more than once.`);
    }
    seen.add(column);
  }
}

/**
 * A single scan that returns nulls, distinct counts, range, and mean per column.
 * Aliases are positional (`c0_nulls`, ...) so unusual column names cannot collide
 * with another column's aggregate alias.
 */
export function profileSql(columns: readonly string[], types: Record<string, string>): string {
  requireColumns(columns);
  const parts: string[] = ["COUNT(*) AS total_rows"];
  columns.forEach((column, index) => {
    const name = quoteIdentifier(column);
    parts.push(`COUNT(*) FILTER (WHERE ${name} IS NULL) AS ${quoteIdentifier(`c${index}_nulls`)}`);
    parts.push(`COUNT(DISTINCT ${name}) AS ${quoteIdentifier(`c${index}_distinct`)}`);
    parts.push(`MIN(${name}) AS ${quoteIdentifier(`c${index}_min`)}`);
    parts.push(`MAX(${name}) AS ${quoteIdentifier(`c${index}_max`)}`);
    if (isNumericType(types[column] ?? "")) {
      parts.push(`AVG(${name}) AS ${quoteIdentifier(`c${index}_mean`)}`);
    }
  });
  return ["SELECT", `  ${parts.join(",\n  ")}`, 'FROM "data"'].join("\n");
}

export function duplicatesSql(): string {
  return [
    "SELECT",
    "  COUNT(*) - (SELECT COUNT(*) FROM (SELECT DISTINCT * FROM \"data\")) AS duplicate_rows",
    'FROM "data"',
  ].join("\n");
}

export function topValuesSql(column: string, limit = 12): string {
  const name = quoteIdentifier(column);
  const rows = Math.max(1, Math.floor(limit));
  return [
    `SELECT CAST(${name} AS VARCHAR) AS value, COUNT(*) AS count`,
    'FROM "data"',
    `WHERE ${name} IS NOT NULL`,
    `GROUP BY CAST(${name} AS VARCHAR)`,
    "ORDER BY count DESC, value",
    `LIMIT ${rows}`,
  ].join("\n");
}

/** Ten equal-width bins over the non-null range; a constant column lands in bucket 0. */
export function histogramSql(column: string, bins = 10): string {
  const name = quoteIdentifier(column);
  const count = Math.max(2, Math.floor(bins));
  return [
    "WITH stats AS (",
    `  SELECT MIN(${name}) AS lo, MAX(${name}) AS hi FROM "data" WHERE ${name} IS NOT NULL`,
    ")",
    "SELECT",
    `  CASE WHEN lo = hi THEN 0 ELSE LEAST(${count - 1}, CAST(FLOOR((${name} - lo) * ${count}.0 / NULLIF(hi - lo, 0)) AS INTEGER)) END AS bucket,`,
    "  COUNT(*) AS count,",
    `  MIN(${name}) AS bucket_min,`,
    `  MAX(${name}) AS bucket_max`,
    'FROM "data", stats',
    `WHERE ${name} IS NOT NULL`,
    "GROUP BY 1",
    "ORDER BY 1",
  ].join("\n");
}

export function readProfiles(
  row: Record<string, unknown> | undefined,
  columns: readonly string[],
  types: Record<string, string>,
): ColumnProfile[] {
  const source = row ?? {};
  return columns.map((column, index) => {
    const numeric = isNumericType(types[column] ?? "");
    return {
      column,
      type: types[column] ?? "UNKNOWN",
      nulls: Number(source[`c${index}_nulls`] ?? 0),
      distinct: Number(source[`c${index}_distinct`] ?? 0),
      min: source[`c${index}_min`] ?? null,
      max: source[`c${index}_max`] ?? null,
      mean: numeric ? Number(source[`c${index}_mean`] ?? 0) : null,
    };
  });
}

export function readBins(rows: readonly Record<string, unknown>[]): DistributionBin[] {
  return rows.map((row) => ({
    bucket: Number(row.bucket ?? 0),
    count: Number(row.count ?? 0),
    min: row.bucket_min ?? null,
    max: row.bucket_max ?? null,
  }));
}

export function readTopValues(rows: readonly Record<string, unknown>[]): TopValue[] {
  return rows.map((row) => ({
    value: row.value === null || row.value === undefined ? "NULL" : String(row.value),
    count: Number(row.count ?? 0),
  }));
}

export function displayValue(value: unknown): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

const DATE_TYPES = /^(DATE|TIMESTAMP|TIMESTAMP_S|TIMESTAMP_MS|TIMESTAMP_NS)$/i;

/**
 * Arrow hands DATE/TIMESTAMP values back as epoch milliseconds. Render those as
 * plain calendar dates instead of the raw integer; everything else falls through.
 */
export function displayCell(value: unknown, type: string): string {
  if (value === null || value === undefined) return "NULL";
  if (typeof value === "number" && DATE_TYPES.test(type)) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      const iso = date.toISOString();
      return type.toUpperCase() === "DATE" ? iso.slice(0, 10) : iso.slice(0, 19).replace("T", " ");
    }
  }
  return displayValue(value);
}

const FORBIDDEN =
  /\b(insert|update|delete|merge|drop|alter|create|replace|attach|detach|copy|install|load|pragma|export|import|call|vacuum|checkpoint|truncate)\b/i;

/**
 * The exploration console is deliberately read-only: one SELECT/WITH statement, no
 * semicolon chaining, no DDL or export verbs. DuckDB-WASM is in-memory anyway, but the
 * guard keeps pasted snippets from surprising the user.
 */
export function isReadOnlyQuery(sql: string): boolean {
  if (typeof sql !== "string") return false;
  const stripped = sql
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim();
  if (stripped === "") return false;
  const body = stripped.replace(/;\s*$/, "");
  if (body.includes(";")) return false;
  if (!/^(select|with)\b/i.test(body)) return false;
  return !FORBIDDEN.test(body);
}
