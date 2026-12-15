import { describe, expect, it } from "vitest";
import {
  datasetMode,
  displayCell,
  displayValue,
  duplicatesSql,
  histogramSql,
  isNumericType,
  isReadOnlyQuery,
  profileSql,
  quoteIdentifier,
  readBins,
  readProfiles,
  readTopValues,
  topValuesSql,
} from "./explore";

const TYPES: Record<string, string> = {
  order_id: "VARCHAR",
  quantity: "INTEGER",
  revenue: "DOUBLE",
  shipped_on: "DATE",
};

describe("datasetMode", () => {
  it("treats tables with every subscription column as cohort data", () => {
    expect(
      datasetMode(["month", "cohort", "plan", "accounts", "mrr", "churned_accounts"]),
    ).toBe("cohort");
  });

  it("keeps cohort mode when extra columns are present", () => {
    expect(
      datasetMode([
        "month",
        "cohort",
        "plan",
        "accounts",
        "mrr",
        "churned_accounts",
        "region",
      ]),
    ).toBe("cohort");
  });

  it("falls back to exploration when a required column is missing", () => {
    expect(datasetMode(["month", "plan", "accounts", "mrr"])).toBe("explore");
    expect(datasetMode([])).toBe("explore");
  });
});

describe("isNumericType", () => {
  it("recognizes DuckDB numeric type families", () => {
    for (const type of ["INTEGER", "BIGINT", "DOUBLE", "FLOAT", "REAL", "DECIMAL(12,2)", "HUGEINT"]) {
      expect(isNumericType(type)).toBe(true);
    }
  });

  it("rejects text, temporal, and boolean types", () => {
    for (const type of ["VARCHAR", "DATE", "TIMESTAMP", "BOOLEAN", ""]) {
      expect(isNumericType(type)).toBe(false);
    }
  });
});

describe("quoteIdentifier", () => {
  it("wraps identifiers and doubles embedded quotes", () => {
    expect(quoteIdentifier("revenue")).toBe('"revenue"');
    expect(quoteIdentifier('we"ird')).toBe('"we""ird"');
    expect(quoteIdentifier(" has space ")).toBe('" has space "');
  });

  it("rejects empty and NUL-bearing identifiers", () => {
    expect(() => quoteIdentifier("")).toThrow(/non-empty/);
    expect(() => quoteIdentifier("   ")).toThrow(/non-empty/);
    expect(() => quoteIdentifier("bad\u0000name")).toThrow(/NUL/);
  });
});

describe("profileSql", () => {
  it("emits positional aliases and aggregates for each column", () => {
    const sql = profileSql(["order_id", "revenue"], TYPES);
    expect(sql).toContain("COUNT(*) AS total_rows");
    expect(sql).toContain('COUNT(*) FILTER (WHERE "order_id" IS NULL) AS "c0_nulls"');
    expect(sql).toContain('COUNT(DISTINCT "revenue") AS "c1_distinct"');
    expect(sql).toContain('MIN("revenue") AS "c1_min"');
    expect(sql).toContain('MAX("revenue") AS "c1_max"');
    expect(sql).toContain('AVG("revenue") AS "c1_mean"');
    expect(sql).toContain('FROM "data"');
  });

  it("skips AVG for non-numeric columns", () => {
    const sql = profileSql(["order_id", "shipped_on"], TYPES);
    expect(sql).not.toContain("AVG(");
    expect(sql).not.toContain("c0_mean");
  });

  it("omits the mean for columns with unknown types", () => {
    const sql = profileSql(["mystery"], {});
    expect(sql).not.toContain("AVG(");
    expect(sql).toContain('"c0_nulls"');
  });

  it("refuses empty and duplicate column lists", () => {
    expect(() => profileSql([], TYPES)).toThrow(/At least one column/);
    expect(() => profileSql(["revenue", "revenue"], TYPES)).toThrow(/more than once/);
  });
});

describe("duplicatesSql", () => {
  it("compares row count against a distinct projection", () => {
    const sql = duplicatesSql();
    expect(sql).toContain("COUNT(*) - (SELECT COUNT(*) FROM (SELECT DISTINCT * FROM \"data\"))");
    expect(sql).toContain('FROM "data"');
  });
});

describe("topValuesSql", () => {
  it("casts to text, ignores nulls, and orders by frequency", () => {
    const sql = topValuesSql("plan");
    expect(sql).toContain('CAST("plan" AS VARCHAR) AS value');
    expect(sql).toContain('WHERE "plan" IS NOT NULL');
    expect(sql).toContain("ORDER BY count DESC, value");
    expect(sql).toContain("LIMIT 12");
  });

  it("clamps the limit to a positive integer", () => {
    expect(topValuesSql("plan", 0)).toContain("LIMIT 1");
    expect(topValuesSql("plan", -4)).toContain("LIMIT 1");
    expect(topValuesSql("plan", 5.9)).toContain("LIMIT 5");
  });
});

describe("histogramSql", () => {
  it("builds ten equal-width buckets by default", () => {
    const sql = histogramSql("revenue");
    expect(sql).toContain("WITH stats AS (");
    expect(sql).toContain('MIN("revenue") AS lo, MAX("revenue") AS hi');
    expect(sql).toContain("LEAST(9,");
    expect(sql).toContain("GROUP BY 1");
  });

  it("places a constant column in bucket zero", () => {
    expect(histogramSql("revenue")).toContain("CASE WHEN lo = hi THEN 0");
  });

  it("clamps bucket counts to at least two", () => {
    expect(histogramSql("revenue", 1)).toContain("LEAST(1,");
    expect(histogramSql("revenue", 0)).toContain("LEAST(1,");
  });
});

describe("readProfiles", () => {
  it("maps positional aliases back onto columns", () => {
    const profiles = readProfiles(
      {
        total_rows: 48,
        c0_nulls: 0,
        c0_distinct: 48,
        c0_min: "A-100",
        c0_max: "A-148",
        c1_nulls: 10,
        c1_distinct: 31,
        c1_min: 0,
        c1_max: 420.5,
        c1_mean: 211.25,
      },
      ["order_id", "revenue"],
      TYPES,
    );
    expect(profiles).toHaveLength(2);
    expect(profiles[0]).toMatchObject({
      column: "order_id",
      type: "VARCHAR",
      nulls: 0,
      distinct: 48,
      min: "A-100",
      max: "A-148",
      mean: null,
    });
    expect(profiles[1]).toMatchObject({
      column: "revenue",
      type: "DOUBLE",
      nulls: 10,
      distinct: 31,
      mean: 211.25,
    });
  });

  it("survives a missing aggregate row", () => {
    const profiles = readProfiles(undefined, ["revenue"], TYPES);
    expect(profiles[0].nulls).toBe(0);
    expect(profiles[0].mean).toBe(0);
    expect(profiles[0].type).toBe("DOUBLE");
  });

  it("flags columns with no recorded type", () => {
    const profiles = readProfiles({}, ["mystery"], {});
    expect(profiles[0].type).toBe("UNKNOWN");
    expect(profiles[0].mean).toBeNull();
  });
});

describe("readBins and readTopValues", () => {
  it("coerces histogram rows to numbers and preserves bounds", () => {
    const bins = readBins([
      { bucket: "0", count: "12", bucket_min: 0, bucket_max: 40 },
      { bucket: 1, count: 7, bucket_min: 41, bucket_max: 90 },
    ]);
    expect(bins).toEqual([
      { bucket: 0, count: 12, min: 0, max: 40 },
      { bucket: 1, count: 7, min: 41, max: 90 },
    ]);
  });

  it("labels null top values explicitly", () => {
    const values = readTopValues([
      { value: "delivered", count: "21" },
      { value: null, count: "3" },
    ]);
    expect(values).toEqual([
      { value: "delivered", count: 21 },
      { value: "NULL", count: 3 },
    ]);
  });
});

describe("displayValue", () => {
  it("renders nulls, booleans, and scalars predictably", () => {
    expect(displayValue(null)).toBe("NULL");
    expect(displayValue(undefined)).toBe("NULL");
    expect(displayValue(true)).toBe("true");
    expect(displayValue(false)).toBe("false");
    expect(displayValue(42.5)).toBe("42.5");
    expect(displayValue("delivered")).toBe("delivered");
  });
});

describe("displayCell", () => {
  it("renders Arrow epoch milliseconds as calendar dates", () => {
    expect(displayCell(1767312000000, "DATE")).toBe("2026-01-02");
    expect(displayCell(1767312000000, "TIMESTAMP")).toBe("2026-01-02 00:00:00");
    expect(displayCell(1767312045000, "TIMESTAMP_MS")).toBe("2026-01-02 00:00:45");
  });

  it("leaves numbers in non-temporal columns untouched", () => {
    expect(displayCell(1767312000000, "BIGINT")).toBe("1767312000000");
    expect(displayCell(42.5, "DOUBLE")).toBe("42.5");
  });

  it("delegates nulls and text to displayValue", () => {
    expect(displayCell(null, "DATE")).toBe("NULL");
    expect(displayCell("A-100", "DATE")).toBe("A-100");
  });
});

describe("isReadOnlyQuery", () => {
  it("accepts simple SELECT and WITH statements", () => {
    expect(isReadOnlyQuery("SELECT * FROM data LIMIT 5")).toBe(true);
    expect(isReadOnlyQuery("  with ranked as (select * from data) select * from ranked")).toBe(
      true,
    );
    expect(isReadOnlyQuery("SELECT * FROM data;")).toBe(true);
  });

  it("allows column names that merely contain forbidden substrings", () => {
    expect(isReadOnlyQuery("SELECT updated_at, created_at FROM data")).toBe(true);
  });

  it("ignores comments when scanning for verbs", () => {
    expect(isReadOnlyQuery("SELECT * FROM data -- drop everything")).toBe(true);
    expect(isReadOnlyQuery("/* delete */ SELECT * FROM data")).toBe(true);
  });

  it("rejects writes, DDL, exports, and stacked statements", () => {
    for (const sql of [
      "DELETE FROM data",
      "UPDATE data SET revenue = 0",
      "DROP TABLE data",
      "CREATE TABLE copy AS SELECT * FROM data",
      "PRAGMA table_info('data')",
      "COPY data TO 'out.csv'",
      "EXPORT DATABASE 'dir'",
      "SELECT 1; SELECT 2",
      "SELECT 1; DROP TABLE data",
    ]) {
      expect(isReadOnlyQuery(sql)).toBe(false);
    }
  });

  it("rejects empty input and non-strings", () => {
    expect(isReadOnlyQuery("")).toBe(false);
    expect(isReadOnlyQuery("   -- just a comment")).toBe(false);
    expect(isReadOnlyQuery(undefined as unknown as string)).toBe(false);
  });
});
