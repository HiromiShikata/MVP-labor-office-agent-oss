export type ConsultationDisposition = "auto_answered" | "needs_review";
export type ConsultationDispositionInput = {
  confidence: number;
  evidenceCount: number;
  singleClearArticle: boolean;
  hasContradiction: boolean;
  forbiddenCategories: string[];
};
export function judgeConsultationDisposition(input: ConsultationDispositionInput): { disposition: ConsultationDisposition; reasons: string[] } {
  const reasons: string[] = [];
  if (input.confidence < 0.92) reasons.push("low_confidence");
  if (input.evidenceCount < 2 && !input.singleClearArticle) reasons.push("insufficient_evidence");
  if (input.hasContradiction) reasons.push("contradiction");
  if (input.forbiddenCategories.length > 0) reasons.push("forbidden_category");
  return { disposition: reasons.length === 0 ? "auto_answered" : "needs_review", reasons };
}
