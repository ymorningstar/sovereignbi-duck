import { describe, expect, it } from "vitest";
import {
  barFractions,
  heatAlpha,
  lineGeometry,
  niceMax,
  pathFrom,
  retentionMatrix,
  yTicks,
} from "./charts";

describe("niceMax", () => {
  it("rounds up to familiar steps", () => {
    expect(niceMax([0])).toBe(1);
    expect(niceMax([4])).toBe(4);
    expect(niceMax([12])).toBe(15);
    expect(niceMax([241000])).toBe(250000);
    expect(niceMax([166700])).toBe(200000);
  });
});

describe("yTicks", () => {
  it("spaces ticks evenly and ends at the maximum", () => {
    expect(yTicks(500000, 4)).toEqual([0, 166667, 333333, 500000]);
  });

  it("requires at least two ticks", () => {
    expect(() => yTicks(10, 1)).toThrow(/two ticks/);
  });
});

describe("lineGeometry", () => {
  it("maps values into the padded drawing area", () => {
    const points = lineGeometry([0, 50, 100], 300, 200, 20);
    expect(points).toHaveLength(3);
    expect(points[0]).toEqual({ x: 20, y: 180 });
    expect(points[2]!.x).toBe(280);
    expect(points[2]!.y).toBe(20);
    expect(points[1]!.x).toBe(150);
  });

  it("centres a single point", () => {
    const [point] = lineGeometry([42], 300, 200, 20);
    expect(point!.x).toBe(150);
    expect(point!.y).toBeCloseTo(45.6, 5);
  });

  it("returns nothing for no data", () => {
    expect(lineGeometry([], 300, 200, 20)).toEqual([]);
  });

  it("rejects charts with no drawing area", () => {
    expect(() => lineGeometry([1], 40, 200, 20)).toThrow(/drawing area/);
  });

  it("clamps negative values to the baseline", () => {
    const points = lineGeometry([-5, 10], 100, 100, 10);
    expect(points[0]!.y).toBe(90);
  });
});

describe("pathFrom", () => {
  it("emits SVG move and line commands", () => {
    expect(pathFrom([{ x: 0, y: 10 }, { x: 20, y: 30 }])).toBe("M0.00,10.00 L20.00,30.00");
    expect(pathFrom([])).toBe("");
  });
});

describe("barFractions", () => {
  it("scales to the largest value", () => {
    expect(barFractions([50, 100, 25])).toEqual([0.5, 1, 0.25]);
    expect(barFractions([0, 0])).toEqual([0, 0]);
  });
});

describe("retentionMatrix", () => {
  const rows = [
    { cohort: "2025-02", month: "2025-02", retention_pct: 100 },
    { cohort: "2025-01", month: "2025-01", retention_pct: 100 },
    { cohort: "2025-01", month: "2025-02", retention_pct: 90 },
  ];

  it("sorts cohorts and months and fills cells", () => {
    const matrix = retentionMatrix(rows);
    expect(matrix.cohorts).toEqual(["2025-01", "2025-02"]);
    expect(matrix.months).toEqual(["2025-01", "2025-02"]);
    expect(matrix.cell("2025-01", "2025-02")).toBe(90);
    expect(matrix.cell("2025-02", "2025-01")).toBeNull();
  });
});

describe("heatAlpha", () => {
  it("scales between the readable minimum and maximum", () => {
    expect(heatAlpha(null)).toBe(0);
    expect(heatAlpha(0)).toBeCloseTo(0.08, 5);
    expect(heatAlpha(100)).toBeCloseTo(0.76, 5);
    expect(heatAlpha(150)).toBeCloseTo(0.76, 5);
  });
});
