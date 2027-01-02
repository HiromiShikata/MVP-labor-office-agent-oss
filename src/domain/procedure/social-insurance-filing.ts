import { buildPremiumRateRow, calculateEmployeePremium, findPremiumRateRow, UnsupportedPrefectureError } from "../premium/calculate-employee-premium";

export type PremiumBreakdownItem = { item: "health" | "care" | "support" | "pension"; rate: number; employeeAmountYen: number };
export type SocialInsuranceFiling = {
  monthlyPayYen: number;
  health: { grade: number; standardRemunerationYen: number };
  pension: { grade: number; standardRemunerationYen: number } | null;
  premiumBreakdown: PremiumBreakdownItem[];
};

const roundRate = (fullYen: number, standardYen: number) => Math.round((fullYen / standardYen) * 10000) / 10000;

export function buildSocialInsuranceFiling(input: {
  monthlyPayYen: number;
  prefecture: string;
  ageYears: number;
  fiscalYearMonth: string;
}): SocialInsuranceFiling | null {
  let premium: ReturnType<typeof calculateEmployeePremium>;
  try {
    premium = calculateEmployeePremium({
      standardRemunerationYen: input.monthlyPayYen,
      prefecture: input.prefecture,
      ageYears: input.ageYears,
      fiscalYearMonth: input.fiscalYearMonth,
    });
  } catch (error) {
    if (error instanceof UnsupportedPrefectureError) return null;
    throw error;
  }
  const row = findPremiumRateRow(input.monthlyPayYen);
  if (!row) return null;
  const breakdownRow = buildPremiumRateRow({ grade: row.grade, prefecture: input.prefecture });
  const standardYen = breakdownRow.standardRemunerationYen;
  const items: PremiumBreakdownItem[] = [
    { item: "health", rate: roundRate(breakdownRow.healthFullYen, standardYen), employeeAmountYen: premium.healthYen },
    { item: "care", rate: roundRate(breakdownRow.healthCareFullYen - breakdownRow.healthFullYen, standardYen), employeeAmountYen: premium.careYen },
    { item: "support", rate: roundRate(breakdownRow.supportFullYen, standardYen), employeeAmountYen: premium.supportYen },
    { item: "pension", rate: roundRate(breakdownRow.pensionFullYen, standardYen), employeeAmountYen: premium.pensionYen },
  ];
  return {
    monthlyPayYen: input.monthlyPayYen,
    health: { grade: breakdownRow.grade, standardRemunerationYen: standardYen },
    pension: breakdownRow.pensionGrade === null ? null : { grade: breakdownRow.pensionGrade, standardRemunerationYen: standardYen },
    premiumBreakdown: items.filter((item) => item.employeeAmountYen > 0),
  };
}
