import { describe, expect, it } from "vitest";
import { kyoukaikenpoR8ChibaPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-chiba-premium-table";
import { chiba2026RateTable } from "./rate-table-chiba-2026";

const roundOfficialDecimalByFootnoteOne = (amount: number) => Math.ceil(amount - 0.5);

const parseOfficialRows = () =>
  kyoukaikenpoR8ChibaPremiumTable
    .split("\n")
    .filter((line) => /^\s*\d/.test(line))
    .map((line) => {
      const gradeMatch = line.match(/^\s*(\d+)(?:\((\d+)\))?\s+/);
      if (!gradeMatch) throw new Error(`Could not parse grade row: ${line}`);
      const grade = Number(gradeMatch[1]);
      const pensionGrade = gradeMatch[2] === undefined ? null : Number(gradeMatch[2]);
      const remainder = line.slice(gradeMatch[0].length);
      const [beforeBand, afterBand] = remainder.split("～");
      const beforeNumbers = beforeBand.match(/\d[\d,]*(?:\.\d+)?/g)?.map((value) => Number(value.replaceAll(",", ""))) ?? [];
      const afterNumbers = afterBand.match(/\d[\d,]*(?:\.\d+)?/g)?.map((value) => Number(value.replaceAll(",", ""))) ?? [];
      const amountCount = pensionGrade === null ? 6 : 8;
      const hasUpperBound = grade !== 50;
      const amounts = afterNumbers.slice(hasUpperBound ? 1 : 0, (hasUpperBound ? 1 : 0) + amountCount);
      if (beforeNumbers.length < (grade === 1 ? 1 : 2) || amounts.length !== amountCount) throw new Error(`Could not parse amounts: ${line}`);
      return {
        grade,
        pensionGrade,
        lowerYen: grade === 1 ? null : beforeNumbers[1],
        upperYen: hasUpperBound ? afterNumbers[0] : null,
        standardRemunerationYen: beforeNumbers[0],
        healthFullYen: roundOfficialDecimalByFootnoteOne(amounts[0]),
        healthHalfYen: roundOfficialDecimalByFootnoteOne(amounts[1]),
        healthCareFullYen: roundOfficialDecimalByFootnoteOne(amounts[2]),
        healthCareHalfYen: roundOfficialDecimalByFootnoteOne(amounts[3]),
        supportFullYen: roundOfficialDecimalByFootnoteOne(amounts[4]),
        supportHalfYen: roundOfficialDecimalByFootnoteOne(amounts[5]),
        pensionFullYen: pensionGrade === null ? 0 : roundOfficialDecimalByFootnoteOne(amounts[6]),
        pensionHalfYen: pensionGrade === null ? 0 : roundOfficialDecimalByFootnoteOne(amounts[7]),
      };
    });

describe("chiba2026RateTable", () => {
  const officialRows = parseOfficialRows();
  const cases = officialRows.map((expected, index) => ({
    name: `matches official grade ${expected.grade}`,
    expected,
    actual: chiba2026RateTable[index],
  }));

  it("contains exactly the 50 official grades in order", () => {
    expect(chiba2026RateTable).toHaveLength(50);
    expect(chiba2026RateTable.map((row) => row.grade)).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
  });

  it.each(cases)("$name using the official 50-sen rounding rule", ({ expected, actual }) => {
    if (!actual) throw new Error(`Missing grade ${expected.grade}`);
    const effectiveUpperYen = actual.upperYen ?? chiba2026RateTable[expected.grade]?.lowerYen ?? null;
    expect({
      grade: actual.grade,
      pensionGrade: actual.pensionGrade,
      lowerYen: expected.lowerYen === null ? null : actual.lowerYen,
      upperYen: effectiveUpperYen,
      standardRemunerationYen: actual.standardRemunerationYen,
      healthFullYen: actual.healthFullYen,
      healthHalfYen: actual.healthHalfYen,
      healthCareFullYen: actual.healthCareFullYen,
      healthCareHalfYen: actual.healthCareHalfYen,
      supportFullYen: actual.supportFullYen,
      supportHalfYen: actual.supportHalfYen,
      pensionFullYen: actual.pensionFullYen,
      pensionHalfYen: actual.pensionHalfYen,
    }).toEqual({
      grade: expected.grade,
      pensionGrade: expected.pensionGrade,
      lowerYen: expected.lowerYen,
      upperYen: expected.upperYen,
      standardRemunerationYen: expected.standardRemunerationYen,
      healthFullYen: expected.healthFullYen,
      healthHalfYen: expected.healthHalfYen,
      healthCareFullYen: expected.healthCareFullYen,
      healthCareHalfYen: expected.healthCareHalfYen,
      supportFullYen: expected.supportFullYen,
      supportHalfYen: expected.supportHalfYen,
      pensionFullYen: expected.pensionFullYen,
      pensionHalfYen: expected.pensionHalfYen,
    });
  });
});
