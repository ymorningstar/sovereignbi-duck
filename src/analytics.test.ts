import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  PANEL_COLUMNS,
  REQUIRED_COLUMNS,
  asNumber,
  buildProof,
  buildQueries,
  canonicalRows,
  normalizeFilters,
  sha256Hex,
  sqlLiteral,
  whereClause,
} from "./analytics";

describe("sqlLiteral", () => {
  it("doubles single quotes", () => {
    expect(sqlLiteral("O'Reilly")).toBe("'O''Reilly'");
  });

  it("rejects empty values and NUL bytes", () => {
    expect(() => sqlLiteral("")).toThrow(/non-empty/);
    expect(() => sqlLiteral("  ")).toThrow(/non-empty/);
    expect(() => sqlLiteral("bad\u0000value")).toThrow(/NUL/);
  });
});

describe("normalizeFilters", () => {
  it("defaults to null", () => {
    expect(normalizeFilters(undefined)).toEqual({ plan: null, cohort: null });
    expect(normalizeFilters({ plan: "", cohort: "" })).toEqual({ plan: null, cohort: null });
  });

  it("keeps real values", () => {
    expect(normalizeFilters({ plan: "Growth" })).toEqual({ plan: "Growth", cohort: null });
  });

  it("rejects non-string values", () => {
    expect(() => normalizeFilters({ plan: 3 as unknown as string })).toThrow(/strings or null/);
  });
});

describe("whereClause", () => {
  it("is empty without filters", () => {
    expect(whereClause({})).toBe("");
  });

  it("combines plan and cohort with AND", () => {
    expect(whereClause({ plan: "Growth", cohort: "2025-02" })).toBe(
      "WHERE plan = 'Growth' AND cohort = '2025-02'",
    );
  });

  it("escapes hostile filter values", () => {
    expect(whereClause({ plan: "x' OR 1=1 --" })).toBe("WHERE plan = 'x'' OR 1=1 --'");
  });
});

describe("buildQueries", () => {
  it("builds all four panels", () => {
    const queries = buildQueries({});
    expect(Object.keys(queries).sort()).toEqual(["kpis", "plans", "retention", "trend"]);
    expect(queries.kpis).toContain("WITH base AS (SELECT * FROM subscriptions)");
    expect(queries.trend).toContain("GROUP BY month");
    expect(queries.plans).toContain("GROUP BY plan");
    expect(queries.retention).toContain("first AS (");
    expect(queries.retention).toContain("retention_pct");
  });

  it("injects filters into every base CTE", () => {
    const queries = buildQueries({ plan: "Scale", cohort: "2025-03" });
    for (const sql of Object.values(queries)) {
      expect(sql).toContain("WHERE plan = 'Scale' AND cohort = '2025-03'");
    }
  });

  it("computes churn and arpu with NULL guards", () => {
    const sql = buildQueries({}).kpis;
    expect(sql).toContain("SUM(base.churned_accounts) * 100.0");
    expect(sql).toContain("NULLIF(SUM(base.accounts), 0)");
    expect(sql).toContain("COALESCE(ROUND(SUM(base.mrr) * 1.0 / NULLIF(SUM(base.accounts), 0), 2), 0) AS arpu");
  });
});

describe("asNumber", () => {
  it("handles the Arrow value shapes DuckDB returns", () => {
    expect(asNumber(42)).toBe(42);
    expect(asNumber(42n)).toBe(42);
    expect(asNumber("4.5")).toBe(4.5);
    expect(asNumber(null)).toBe(0);
    expect(asNumber(undefined)).toBe(0);
    expect(asNumber("not a number")).toBe(0);
    expect(asNumber(Number.POSITIVE_INFINITY)).toBe(0);
  });
});

describe("canonicalRows", () => {
  it("projects columns in the declared order", () => {
    const rows = [{ b: 2, a: 1 }, { a: 3 }];
    expect(canonicalRows(rows, ["a", "b"])).toBe("[[1,2],[3,null]]");
  });
});

describe("sha256Hex", () => {
  it("matches the standard test vector", async () => {
    expect(await sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});

describe("buildProof", () => {
  it("hashes only the panel columns and reports the row count", async () => {
    const rows = [{ month: "2025-01", mrr: 10, ignored: "x" }];
    const proof = await buildProof("trend", "SELECT 1", rows);
    expect(proof.panel).toBe("trend");
    expect(proof.rowCount).toBe(1);
    expect(proof.sql).toBe("SELECT 1");
    expect(proof.hash).toBe(await sha256Hex(canonicalRows(rows, PANEL_COLUMNS.trend)));
    expect(proof.hash).toHaveLength(64);
  });

  it("changes the hash when a compared value changes", async () => {
    const a = await buildProof("plans", "q", [{ plan: "Starter", mrr: 10, accounts: 1 }]);
    const b = await buildProof("plans", "q", [{ plan: "Starter", mrr: 11, accounts: 1 }]);
    expect(a.hash).not.toBe(b.hash);
  });
});

describe("sample export", () => {
  const csv = readFileSync(new URL("../examples/mena-subscriptions.csv", import.meta.url), "utf8");
  const [header, ...lines] = csv.trim().split(/\r?\n/);

  it("ships the documented columns in order", () => {
    expect(header!.split(",")).toEqual([...REQUIRED_COLUMNS]);
  });

  it("keeps every row numeric and internally consistent", () => {
    expect(lines.length).toBeGreaterThan(100);
    for (const line of lines) {
      const cells = line.split(",");
      expect(cells).toHaveLength(REQUIRED_COLUMNS.length);
      const [month, cohort, , accounts, mrr, churned] = cells;
      expect(month).toMatch(/^\d{4}-\d{2}$/);
      expect(String(month) >= String(cohort)).toBe(true);
      expect(Number(accounts)).toBeGreaterThan(0);
      expect(Number(mrr)).toBeGreaterThan(0);
      expect(Number(churned)).toBeGreaterThanOrEqual(0);
    }
  });
});
