import { buildPremiumRateRow, type PremiumRateRow } from "./calculate-employee-premium";

export type ChibaRateRow = PremiumRateRow;

export const chiba2026RateTable: ChibaRateRow[] = Array.from({ length: 50 }, (_, index) => buildPremiumRateRow({ grade: index + 1, prefecture: "千葉県" }));
