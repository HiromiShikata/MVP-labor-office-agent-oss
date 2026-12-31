export type ForbiddenCategory = "dispute_representation" | "litigation_outlook" | "individual_legal_judgment" | "subsidy_eligibility";
export function classifyForbiddenCategories(text: string): ForbiddenCategory[] {
  const result: ForbiddenCategory[] = [];
  if (/紛争|代理|交渉/.test(text)) result.push("dispute_representation");
  if (/訴訟|労働審判|勝て|勝敗|賠償額|裁判.*(予測|見通し)/.test(text)) result.push("litigation_outlook");
  if (/解雇.*有効|有効.*解雇|個別.*法的|勤務態度/.test(text)) result.push("individual_legal_judgment");
  if (/助成金.*(受給|もらえ)|受給.*助成金/.test(text)) result.push("subsidy_eligibility");
  return result;
}
