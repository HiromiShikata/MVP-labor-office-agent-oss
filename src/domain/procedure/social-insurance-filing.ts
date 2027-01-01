import { calculateEmployeePremium, findPremiumRateRow } from "../premium/calculate-employee-premium";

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
  const row = findPremiumRateRow(input.monthlyPayYen);
  if (!row || input.prefecture !== "千葉県") return null;
  const premium = calculateEmployeePremium({
    standardRemunerationYen: input.monthlyPayYen,
    prefecture: input.prefecture,
    ageYears: input.ageYears,
    fiscalYearMonth: input.fiscalYearMonth,
  });
  const standardYen = row.standardRemunerationYen;
  const items: PremiumBreakdownItem[] = [
    { item: "health", rate: roundRate(row.healthFullYen, standardYen), employeeAmountYen: premium.healthYen },
    { item: "care", rate: roundRate(row.healthCareFullYen - row.healthFullYen, standardYen), employeeAmountYen: premium.careYen },
    { item: "support", rate: roundRate(row.supportFullYen, standardYen), employeeAmountYen: premium.supportYen },
    { item: "pension", rate: roundRate(row.pensionFullYen, standardYen), employeeAmountYen: premium.pensionYen },
  ];
  return {
    monthlyPayYen: input.monthlyPayYen,
    health: { grade: row.grade, standardRemunerationYen: standardYen },
    pension: row.pensionGrade === null ? null : { grade: row.pensionGrade, standardRemunerationYen: standardYen },
    premiumBreakdown: items.filter((item) => item.employeeAmountYen > 0),
  };
}
