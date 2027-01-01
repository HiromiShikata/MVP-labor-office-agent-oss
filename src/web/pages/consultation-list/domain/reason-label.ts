const labels: Record<string, string> = {
  low_confidence: "確信度が低い",
  insufficient_evidence: "根拠が不足",
  missing_evidence: "根拠が不足",
  contradiction: "根拠が矛盾",
  forbidden_category: "紛争・個別の法的判断",
  invalid_model_output: "AI の出力が不正",
  evidence_search_failed: "根拠の検索に失敗",
  ai_budget_exhausted: "AI の利用上限",
};

export function reasonLabel(reason: string, evidenceCount?: number): string {
  if ((reason === "insufficient_evidence" || reason === "missing_evidence") && typeof evidenceCount === "number") {
    return `根拠が ${evidenceCount} 件`;
  }
  return labels[reason] ?? "その他の理由";
}
