import { describe, expect, it } from "vitest";
import { initialLanguage, isLang, strings } from "./i18n";

describe("translations", () => {
  it("cover the same keys in both languages", () => {
    expect(Object.keys(strings.ar).sort()).toEqual(Object.keys(strings.en).sort());
  });

  it("never leave a string empty", () => {
    for (const lang of ["en", "ar"] as const) {
      for (const [key, value] of Object.entries(strings[lang])) {
        expect(value.trim(), `${lang}.${key}`).not.toBe("");
      }
    }
  });

  it("translate distinct values where wording matters", () => {
    expect(strings.ar.kpis).not.toBe(strings.en.kpis);
    expect(strings.ar.footer).not.toBe(strings.en.footer);
    expect(strings.ar.proofs).toContain("SQL");
  });

  it("identify the supported languages", () => {
    expect(isLang("en")).toBe(true);
    expect(isLang("ar")).toBe(true);
    expect(isLang("fr")).toBe(false);
    expect(isLang(null)).toBe(false);
  });
});

describe("initialLanguage", () => {
  it("prefers stored choice, then the URL, then English", () => {
    expect(initialLanguage("ar", "?lang=en")).toBe("ar");
    expect(initialLanguage("fr", "?lang=ar")).toBe("ar");
    expect(initialLanguage(null, "?lang=en")).toBe("en");
    expect(initialLanguage(null, "")).toBe("en");
    expect(initialLanguage(null, "?lang=fr")).toBe("en");
  });
});
