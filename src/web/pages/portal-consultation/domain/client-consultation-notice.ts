const budgetNotice = "今日は AI による回答を止めているため、社労士が確認して返信します。";
const answerFailureNotice = "AI が回答を作れなかったため、社労士が確認して返信します。";
const evidenceNotice = "関連する条文が見つからなかったため、社労士が確認して返信します。";
const genericNotice = "社労士が内容を確認して返信します。";

export function clientReviewNotice(reasons?: string[]): string {
  if (reasons?.includes("ai_budget_exhausted")) return budgetNotice;
  if (reasons?.some((reason) => reason === "invalid_model_output" || reason === "evidence_search_failed")) return answerFailureNotice;
  if (reasons?.some((reason) => reason === "insufficient_evidence" || reason === "missing_evidence")) return evidenceNotice;
  return genericNotice;
}

export function consultationSubmittedNotice(reasons?: string[]): string {
  return reasons?.includes("ai_budget_exhausted") ? `相談を受け付けました。${clientReviewNotice(reasons)}` : "相談を受け付けました。";
}
