import { describe, expect, it } from "vitest";
import { generateDemoCsv } from "./demo";

function parse(csv: string): string[][] {
  return csv
    .trim()
    .split("\n")
    .map((line) => line.split(","));
}

describe("generateDemoCsv", () => {
  it("writes the documented header", () => {
    expect(parse(generateDemoCsv().csv)[0]).toEqual([
      "month",
      "cohort",
      "plan",
      "accounts",
      "mrr",
      "churned_accounts",
    ]);
  });

  it("generates six cohorts, twelve months, three plans, and 171 rows", () => {
    const demo = generateDemoCsv();
    expect(demo.cohorts).toHaveLength(6);
    expect(demo.months).toHaveLength(12);
    expect(demo.plans).toEqual(["Starter", "Growth", "Scale"]);
    expect(parse(demo.csv)).toHaveLength(172);
  });

  it("is deterministic", () => {
    expect(generateDemoCsv().csv).toBe(generateDemoCsv().csv);
  });

  it("matches the dashboard totals for the latest month", () => {
    const rows = parse(generateDemoCsv().csv).slice(1);
    const latest = rows.filter((row) => row[0] === "2025-12");
    const accounts = latest.reduce((total, row) => total + Number(row[3]), 0);
    const mrr = latest.reduce((total, row) => total + Number(row[4]), 0);
    expect(accounts).toBe(2174);
    expect(mrr).toBeCloseTo(164096, 2);
  });

  it("starts each cohort at 100% retention with no churn", () => {
    const rows = parse(generateDemoCsv().csv).slice(1);
    for (const cohort of ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"]) {
      const first = rows.filter((row) => row[0] === cohort && row[1] === cohort);
      expect(first).toHaveLength(3);
      expect(first.every((row) => Number(row[5]) === 0)).toBe(true);
      expect(first.every((row) => Number(row[3]) > 0)).toBe(true);
    }
  });

  it("never emits negative accounts, revenue, or churn", () => {
    for (const row of parse(generateDemoCsv().csv).slice(1)) {
      expect(Number(row[3])).toBeGreaterThanOrEqual(0);
      expect(Number(row[4])).toBeGreaterThanOrEqual(0);
      expect(Number(row[5])).toBeGreaterThanOrEqual(0);
    }
  });

  it("keeps the cohort month in the month list", () => {
    const demo = generateDemoCsv();
    for (const cohort of demo.cohorts) {
      expect(demo.months).toContain(cohort);
    }
  });
});
