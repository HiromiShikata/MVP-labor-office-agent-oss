import { describe, expect, it } from "vitest";
import { kyoukaikenpoR8ChibaPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-chiba-premium-table";
import { kyoukaikenpoR8HokkaidoPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-hokkaido-premium-table";
import { kyoukaikenpoR8NiigataPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-niigata-premium-table";
import { kyoukaikenpoR8OsakaPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-osaka-premium-table";
import { kyoukaikenpoR8SagaPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-saga-premium-table";
import { kyoukaikenpoR8TokyoPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-tokyo-premium-table";
import { buildPremiumRateRow } from "./calculate-employee-premium";

const roundOfficialDecimal = (amount: number) => Math.ceil(amount - 0.5);
const parseOfficialRows = (fixture: string) =>
  fixture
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
      const amounts = afterNumbers.slice(grade === 50 ? 0 : 1, (grade === 50 ? 0 : 1) + amountCount);
      return {
        grade,
        pensionGrade,
        lowerYen: grade === 1 ? beforeNumbers[0] : beforeNumbers[1],
        upperYen: grade === 50 ? null : afterNumbers[0],
        standardRemunerationYen: beforeNumbers[0],
        healthFullYen: roundOfficialDecimal(amounts[0]),
        healthHalfYen: roundOfficialDecimal(amounts[1]),
        healthCareFullYen: roundOfficialDecimal(amounts[2]),
        healthCareHalfYen: roundOfficialDecimal(amounts[3]),
        supportFullYen: roundOfficialDecimal(amounts[4]),
        supportHalfYen: roundOfficialDecimal(amounts[5]),
        pensionFullYen: pensionGrade === null ? 0 : roundOfficialDecimal(amounts[6]),
        pensionHalfYen: pensionGrade === null ? 0 : roundOfficialDecimal(amounts[7]),
      };
    });

describe("buildPremiumRateRow", () => {
  const prefectureFixtures = [
    ["千葉県", kyoukaikenpoR8ChibaPremiumTable],
    ["東京都", kyoukaikenpoR8TokyoPremiumTable],
    ["北海道", kyoukaikenpoR8HokkaidoPremiumTable],
    ["大阪府", kyoukaikenpoR8OsakaPremiumTable],
    ["佐賀県", kyoukaikenpoR8SagaPremiumTable],
    ["新潟県", kyoukaikenpoR8NiigataPremiumTable],
  ] as const;
  const cases = prefectureFixtures.flatMap(([prefecture, fixture]) =>
    parseOfficialRows(fixture).map((expected) => ({ name: `${prefecture} grade ${expected.grade}`, prefecture, expected })),
  );

  it.each(cases)("matches the official $name amounts", ({ prefecture, expected }) => {
    expect(buildPremiumRateRow({ grade: expected.grade, prefecture })).toEqual(expected);
  });

  it("rounds 2821.7 upward and 2856.5 downward", () => {
    expect(roundOfficialDecimal(2821.7)).toBe(2822);
    expect(roundOfficialDecimal(2856.5)).toBe(2856);
  });
});
