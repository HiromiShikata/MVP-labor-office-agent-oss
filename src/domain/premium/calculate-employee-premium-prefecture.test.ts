import { describe, expect, it } from "vitest";
import { buildPremiumRateRow, calculateEmployeePremium, UnsupportedPrefectureError } from "./calculate-employee-premium";

describe("calculateEmployeePremium for prefectures", () => {
  const prototypePrefectures = ["constructor", "toString", "__proto__", "hasOwnProperty"];
  const cases = [
    {
      name: "charges Tokyo care insurance for age 40",
      ageYears: 40,
      expected: { healthYen: 15760, careYen: 2592, supportYen: 368, pensionYen: 29280, totalYen: 48000 },
    },
    {
      name: "does not charge Tokyo care insurance under age 40",
      ageYears: 30,
      expected: { healthYen: 15760, careYen: 0, supportYen: 368, pensionYen: 29280, totalYen: 45408 },
    },
    {
      name: "keeps the existing Chiba result",
      ageYears: 40,
      expected: { healthYen: 15568, careYen: 2592, supportYen: 368, pensionYen: 29280, totalYen: 47808 },
      prefecture: "千葉県",
    },
  ];

  it.each(cases)("$name", ({ ageYears, expected, prefecture = "東京都" }) => {
    expect(calculateEmployeePremium({ standardRemunerationYen: 320000, prefecture, ageYears, fiscalYearMonth: "2026-04" })).toEqual(expected);
  });

  it("reports the unsupported prefecture code and name", () => {
    try {
      calculateEmployeePremium({ standardRemunerationYen: 320000, prefecture: "架空県", ageYears: 40, fiscalYearMonth: "2026-04" });
      throw new Error("expected calculateEmployeePremium to throw");
    } catch (error) {
      expect(error).toMatchObject({ code: "unsupported_prefecture", prefecture: "架空県" });
    }
  });

  it.each(prototypePrefectures)("rejects prototype property name %s", (prefecture) => {
    let error: unknown;
    try {
      calculateEmployeePremium({ standardRemunerationYen: 320000, prefecture, ageYears: 40, fiscalYearMonth: "2026-04" });
    } catch (caughtError) {
      error = caughtError;
    }
    expect(error).toBeInstanceOf(UnsupportedPrefectureError);
    expect(error).toMatchObject({ code: "unsupported_prefecture", prefecture });
  });

  it.each(prototypePrefectures)("rejects prototype property name %s in premium rate row", (prefecture) => {
    let error: unknown;
    try {
      buildPremiumRateRow({ grade: 12, prefecture });
    } catch (caughtError) {
      error = caughtError;
    }
    expect(error).toBeInstanceOf(UnsupportedPrefectureError);
    expect(error).toMatchObject({ code: "unsupported_prefecture", prefecture });
  });
});
