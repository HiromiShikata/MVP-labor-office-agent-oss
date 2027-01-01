import { chiba2026RateTable } from "./rate-table-chiba-2026";
export type EmployeePremiumInput = { standardRemunerationYen: number; prefecture: string; ageYears: number; fiscalYearMonth: string };
export type EmployeePremium = { healthYen: number; careYen: number; supportYen: number; pensionYen: number; totalYen: number };
export function findPremiumRateRow(monthlyRemunerationYen: number) {
  return chiba2026RateTable.find((candidate, index) => {
    const nextLowerYen = chiba2026RateTable[index + 1]?.lowerYen ?? null;
    const upperYen = candidate.upperYen ?? nextLowerYen;
    return monthlyRemunerationYen >= candidate.lowerYen && (upperYen === null || monthlyRemunerationYen < upperYen);
  });
}
export function calculateEmployeePremium(input: EmployeePremiumInput): EmployeePremium {
  if (input.prefecture !== "千葉県") throw new Error("unsupported prefecture");
  const row = findPremiumRateRow(input.standardRemunerationYen);
  if (!row) throw new Error("remuneration is not in the table");
  const healthYen = row.healthHalfYen;
  const careYen = input.ageYears >= 40 && input.ageYears <= 64 ? row.healthCareHalfYen - row.healthHalfYen : 0;
  const supportYen = row.supportHalfYen;
  const pensionYen = row.pensionHalfYen;
  return { healthYen, careYen, supportYen, pensionYen, totalYen: healthYen + careYen + supportYen + pensionYen };
}
