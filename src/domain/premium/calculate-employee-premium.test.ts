import { describe, expect, it } from "vitest";
import { calculateEmployeePremium } from "./calculate-employee-premium";
import { chiba2026RateTable } from "./rate-table-chiba-2026";

describe("calculateEmployeePremium", () => {
  const cases = [
    {
      name: "calculates the employee share for a 40-year-old in Chiba",
      input: { standardRemunerationYen: 320000, prefecture: "千葉県", ageYears: 40, fiscalYearMonth: "2026-04" },
      expected: { healthYen: 15568, careYen: 2592, supportYen: 368, pensionYen: 29280, totalYen: 47808 },
    },
    {
      name: "does not charge care insurance under age 40",
      input: { standardRemunerationYen: 320000, prefecture: "千葉県", ageYears: 39, fiscalYearMonth: "2026-04" },
      expected: { healthYen: 15568, careYen: 0, supportYen: 368, pensionYen: 29280, totalYen: 45216 },
    },
    {
      name: "maps ordinary pay inside a grade band to its standard remuneration",
      input: { standardRemunerationYen: 320001, prefecture: "千葉県", ageYears: 40, fiscalYearMonth: "2026-04" },
      expected: { healthYen: 15568, careYen: 2592, supportYen: 368, pensionYen: 29280, totalYen: 47808 },
    },
    {
      name: "rejects an unsupported prefecture",
      input: { standardRemunerationYen: 320000, prefecture: "架空県", ageYears: 40, fiscalYearMonth: "2026-04" },
      expectedError: true,
    },
    {
      name: "rejects remuneration outside the table",
      input: { standardRemunerationYen: 12345, prefecture: "千葉県", ageYears: 40, fiscalYearMonth: "2026-04" },
      expectedError: true,
    },
  ];

  it.each(cases)("$name", ({ input, expected, expectedError }) => {
    if (expectedError) {
      expect(() => calculateEmployeePremium(input)).toThrow(Error);
    } else {
      expect(calculateEmployeePremium(input)).toEqual(expected);
    }
  });

  const firstBand = chiba2026RateTable[0];
  const lastBand = chiba2026RateTable.at(-1);
  if (!lastBand || firstBand.upperYen === null) throw new Error("rate table must have a first finite band and a last open band");
  const bandCases = [
    { name: "accepts the first band upper boundary minus one", pay: firstBand.upperYen - 1, row: firstBand },
    { name: "moves the first upper boundary into the next band", pay: firstBand.upperYen, row: chiba2026RateTable[1] },
    { name: "accepts the last open band lower boundary", pay: lastBand.lowerYen, row: lastBand },
    { name: "accepts a value in the last open band", pay: lastBand.lowerYen + 1, row: lastBand },
    { name: "accepts pay above 1,390,000 yen in the last open band", pay: 1_390_001, row: lastBand },
  ];

  it.each(bandCases)("$name", ({ pay, row }) => {
    const premium = calculateEmployeePremium({ standardRemunerationYen: pay, prefecture: "千葉県", ageYears: 40, fiscalYearMonth: "2026-04" });
    expect(premium.totalYen).toBe(row.healthCareHalfYen + row.supportHalfYen + row.pensionHalfYen);
  });

  it("rejects pay below the lowest remuneration band", () => {
    expect(() =>
      calculateEmployeePremium({ standardRemunerationYen: firstBand.lowerYen - 1, prefecture: "千葉県", ageYears: 40, fiscalYearMonth: "2026-04" }),
    ).toThrow("remuneration is not in the table");
  });
});
