import { describe, expect, it } from "vitest";
import { kyoukaikenpoR8ChibaPremiumTable } from "./__fixtures__/kyoukaikenpo-r8-chiba-premium-table";
import { careRateTenThousandths, pensionRateTenThousandths, premiumGradeTable, supportRateTenThousandths } from "./premium-grade-table";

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
      return {
        grade,
        pensionGrade,
        lowerYen: grade === 1 ? beforeNumbers[0] : beforeNumbers[1],
        upperYen: grade === 50 ? null : afterNumbers[0],
        standardRemunerationYen: beforeNumbers[0],
      };
    });

describe("premiumGradeTable", () => {
  it("contains the shared 50-grade table from the Chiba official fixture", () => {
    expect(premiumGradeTable).toHaveLength(50);
    expect(premiumGradeTable.map((row) => row.grade)).toEqual(Array.from({ length: 50 }, (_, index) => index + 1));
    expect(
      premiumGradeTable.map(({ grade, pensionGrade, lowerYen, upperYen, standardRemunerationYen }) => ({
        grade,
        pensionGrade,
        lowerYen,
        upperYen,
        standardRemunerationYen,
      })),
    ).toEqual(parseOfficialRows());
  });

  it("exports the common care, support and pension rates", () => {
    expect(careRateTenThousandths).toBe(162);
    expect(supportRateTenThousandths).toBe(23);
    expect(pensionRateTenThousandths).toBe(1830);
  });
});
