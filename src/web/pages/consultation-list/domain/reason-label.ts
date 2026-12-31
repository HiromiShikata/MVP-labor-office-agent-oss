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

export function reasonLabel(reason: string, evidenceCount?: number, createdAt?: string, timeZone = "Asia/Tokyo"): string {
  if ((reason === "insufficient_evidence" || reason === "missing_evidence") && typeof evidenceCount === "number") {
    return evidenceCount === 0 ? "根拠が見つからない" : `根拠が ${evidenceCount} 件`;
  }
  if (reason === "ai_budget_exhausted") {
    if (!createdAt) return "AI の利用上限のため停止";
    const resume = new Date(createdAt);
    resume.setUTCHours(24, 0, 0, 0);
    const parts = Object.fromEntries(
      new Intl.DateTimeFormat("ja-JP", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
      })
        .formatToParts(resume)
        .map((part) => [part.type, part.value]),
    );
    return `AI の利用上限のため停止。${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute} に再開`;
  }
  if (reason === "invalid_model_output") return "AI が回答を作れなかった";
  if (reason === "model_evaluation_failed") return "評価の基準に届かないモデルのため、社労士が全件確認";
  if (reason === "model_not_evaluated") return "評価の記録がないモデルのため、社労士が全件確認";
  return labels[reason] ?? "その他の理由";
}
