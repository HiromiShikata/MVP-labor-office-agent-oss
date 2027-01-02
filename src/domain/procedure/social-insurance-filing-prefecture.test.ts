import { describe, expect, it } from "vitest";
import { buildSocialInsuranceFiling } from "./social-insurance-filing";

describe("buildSocialInsuranceFiling for prefectures", () => {
  const prototypePrefectures = ["constructor", "toString", "__proto__", "hasOwnProperty"];

  it("builds a filing for Tokyo", () => {
    expect(buildSocialInsuranceFiling({ monthlyPayYen: 320000, prefecture: "東京都", ageYears: 40, fiscalYearMonth: "2026-04" })).not.toBeNull();
  });

  it("returns null for an unknown prefecture", () => {
    expect(buildSocialInsuranceFiling({ monthlyPayYen: 320000, prefecture: "架空県", ageYears: 40, fiscalYearMonth: "2026-04" })).toBeNull();
  });

  it.each(prototypePrefectures)("returns null for prototype property name %s", (prefecture) => {
    expect(buildSocialInsuranceFiling({ monthlyPayYen: 320000, prefecture, ageYears: 40, fiscalYearMonth: "2026-04" })).toBeNull();
  });
});
