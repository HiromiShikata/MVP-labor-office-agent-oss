import { describe, expect, it } from "vitest";
import { reasonLabel } from "./reason-label";

describe("reasonLabel", () => {
  it.each([
    ["low_confidence", "確信度が低い"],
    ["insufficient_evidence", "根拠が不足"],
    ["missing_evidence", "根拠が不足"],
    ["contradiction", "根拠が矛盾"],
    ["forbidden_category", "紛争・個別の法的判断"],
    ["invalid_model_output", "AI が回答を作れなかった"],
    ["evidence_search_failed", "根拠の検索に失敗"],
    ["ai_budget_exhausted", "AI の利用上限のため停止"],
    ["model_evaluation_failed", "評価の基準に届かないモデルのため、社労士が全件確認"],
    ["model_not_evaluated", "評価の記録がないモデルのため、社労士が全件確認"],
    ["unknown_reason", "その他の理由"],
  ])("maps %s to its Japanese label", (reason, expected) => {
    expect(reasonLabel(reason)).toBe(expected);
  });

  it.each([
    ["insufficient_evidence", 1, "根拠が 1 件"],
    ["missing_evidence", 0, "根拠が見つからない"],
    ["insufficient_evidence", 0, "根拠が見つからない"],
    ["insufficient_evidence", 2, "根拠が 2 件"],
    ["insufficient_evidence", undefined, "根拠が不足"],
    ["low_confidence", 1, "確信度が低い"],
  ])("uses the evidence count only for evidence reasons", (reason, evidenceCount, expected) => {
    expect(reasonLabel(reason, evidenceCount)).toBe(expected);
  });

  it.each([
    ["2026-12-30T10:00:00Z", "UTC", "AI の利用上限のため停止。2026/12/31 00:00 に再開"],
    ["2026-12-30T23:30:00Z", "UTC", "AI の利用上限のため停止。2026/12/31 00:00 に再開"],
  ])("shows the next UTC quota reset for %s", (createdAt, timeZone, expected) => {
    expect(reasonLabel("ai_budget_exhausted", undefined, createdAt, timeZone)).toBe(expected);
  });

  it("shows the quota reset in Japan time when no time zone is given", () => {
    expect(reasonLabel("ai_budget_exhausted", undefined, "2026-12-30T10:00:00Z")).toBe("AI の利用上限のため停止。2026/12/31 09:00 に再開");
  });
});
