import { describe, expect, it } from "vitest";
import {
  formatCompactCurrency,
  formatCount,
  formatCurrency,
  formatMonth,
  formatPercent,
  formatShortMonth,
} from "./format";

describe("English formatting", () => {
  it("formats currency without cents", () => {
    expect(formatCurrency(164096, "en")).toBe("$164,096");
    expect(formatCurrency(75.4, "en")).toBe("$75");
  });

  it("formats compact currency", () => {
    expect(formatCompactCurrency(164096, "en")).toBe("$164.1K");
  });

  it("formats percentages from percentage points", () => {
    expect(formatPercent(7, "en")).toBe("7.0%");
    expect(formatPercent(93.46, "en")).toBe("93.5%");
  });

  it("formats counts", () => {
    expect(formatCount(2174, "en")).toBe("2,174");
  });

  it("formats months", () => {
    expect(formatMonth("2025-01", "en")).toBe("Jan 2025");
    expect(formatShortMonth("2025-12", "en")).toBe("Dec");
  });

  it("returns unusable months unchanged", () => {
    expect(formatMonth("not-a-month", "en")).toBe("not-a-month");
  });
});

describe("Arabic formatting", () => {
  it("produces Arabic-Indic digits and localised labels", () => {
    const formatted = formatCurrency(164096, "ar");
    expect(formatted).not.toBe("$164,096");
    expect(/[٠-٩]/.test(formatted)).toBe(true);
    expect(formatMonth("2025-01", "ar")).not.toBe("Jan 2025");
  });
});
