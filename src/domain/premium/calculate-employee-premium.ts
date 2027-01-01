import { prefectureHealthRateTenThousandths } from "./prefecture-health-rate";
import { careRateTenThousandths, type PremiumGradeRow, pensionRateTenThousandths, premiumGradeTable, supportRateTenThousandths } from "./premium-grade-table";

export type EmployeePremiumInput = { standardRemunerationYen: number; prefecture: string; ageYears: number; fiscalYearMonth: string };
export type EmployeePremium = { healthYen: number; careYen: number; supportYen: number; pensionYen: number; totalYen: number };
export type PremiumRateRow = PremiumGradeRow & {
  healthFullYen: number;
  healthHalfYen: number;
  healthCareFullYen: number;
  healthCareHalfYen: number;
  supportFullYen: number;
  supportHalfYen: number;
  pensionFullYen: number;
  pensionHalfYen: number;
};

export class UnsupportedPrefectureError extends Error {
  readonly code = "unsupported_prefecture";
  readonly prefecture: string;

  constructor(prefecture: string) {
    super(`Unsupported prefecture: ${prefecture}`);
    this.name = "UnsupportedPrefectureError";
    this.prefecture = prefecture;
  }
}

const roundOfficialAmount = (numerator: number, denominator: number) => Math.ceil((numerator * 2 - denominator) / (2 * denominator));
const healthRateTenThousandthsOf = (prefecture: string) =>
  Object.hasOwn(prefectureHealthRateTenThousandths, prefecture) ? prefectureHealthRateTenThousandths[prefecture] : undefined;

export function buildPremiumRateRow(input: { grade: number; prefecture: string }): PremiumRateRow {
  const gradeRow = premiumGradeTable.find((candidate) => candidate.grade === input.grade);
  if (!gradeRow) throw new Error(`Unknown premium grade: ${input.grade}`);
  const healthRate = healthRateTenThousandthsOf(input.prefecture);
  if (healthRate === undefined) throw new UnsupportedPrefectureError(input.prefecture);
  const standard = gradeRow.standardRemunerationYen;
  return {
    ...gradeRow,
    healthFullYen: roundOfficialAmount(standard * healthRate, 10000),
    healthHalfYen: roundOfficialAmount(standard * healthRate, 20000),
    healthCareFullYen: roundOfficialAmount(standard * (healthRate + careRateTenThousandths), 10000),
    healthCareHalfYen: roundOfficialAmount(standard * (healthRate + careRateTenThousandths), 20000),
    supportFullYen: roundOfficialAmount(standard * supportRateTenThousandths, 10000),
    supportHalfYen: roundOfficialAmount(standard * supportRateTenThousandths, 20000),
    pensionFullYen: gradeRow.pensionGrade === null ? 0 : roundOfficialAmount(standard * pensionRateTenThousandths, 10000),
    pensionHalfYen: gradeRow.pensionGrade === null ? 0 : roundOfficialAmount(standard * pensionRateTenThousandths, 20000),
  };
}

export function findPremiumRateRow(monthlyRemunerationYen: number) {
  return premiumGradeTable
    .map((candidate) => buildPremiumRateRow({ grade: candidate.grade, prefecture: "千葉県" }))
    .find((candidate, index, rows) => {
      const nextLowerYen = rows[index + 1]?.lowerYen ?? null;
      const upperYen = candidate.upperYen ?? nextLowerYen;
      return monthlyRemunerationYen >= candidate.lowerYen && (upperYen === null || monthlyRemunerationYen < upperYen);
    });
}

const findPremiumGradeRow = (monthlyRemunerationYen: number) =>
  premiumGradeTable.find((candidate, index) => {
    const nextLowerYen = premiumGradeTable[index + 1]?.lowerYen ?? null;
    const upperYen = candidate.upperYen ?? nextLowerYen;
    return monthlyRemunerationYen >= candidate.lowerYen && (upperYen === null || monthlyRemunerationYen < upperYen);
  });

export function calculateEmployeePremium(input: EmployeePremiumInput): EmployeePremium {
  if (healthRateTenThousandthsOf(input.prefecture) === undefined) throw new UnsupportedPrefectureError(input.prefecture);
  const gradeRow = findPremiumGradeRow(input.standardRemunerationYen);
  if (!gradeRow) throw new Error("remuneration is not in the table");
  const row = buildPremiumRateRow({ grade: gradeRow.grade, prefecture: input.prefecture });
  const healthYen = row.healthHalfYen;
  const careYen = input.ageYears >= 40 && input.ageYears <= 64 ? row.healthCareHalfYen - row.healthHalfYen : 0;
  const supportYen = row.supportHalfYen;
  const pensionYen = row.pensionHalfYen;
  return { healthYen, careYen, supportYen, pensionYen, totalYen: healthYen + careYen + supportYen + pensionYen };
}
