import { describe, expect, it } from "vitest";
import { reasonLabel } from "./reason-label";

describe("reasonLabel", () => {
  it.each([
    ["low_confidence", "確信度が低い"],
    ["insufficient_evidence", "根拠が不足"],
    ["missing_evidence", "根拠が不足"],
    ["contradiction", "根拠が矛盾"],
    ["forbidden_category", "紛争・個別の法的判断"],
    ["invalid_model_output", "AI の出力が不正"],
    ["evidence_search_failed", "根拠の検索に失敗"],
    ["ai_budget_exhausted", "AI の利用上限"],
    ["unknown_reason", "その他の理由"],
  ])("maps %s to its Japanese label", (reason, expected) => {
    expect(reasonLabel(reason)).toBe(expected);
  });

  it.each([
    ["insufficient_evidence", 1, "根拠が 1 件"],
    ["missing_evidence", 0, "根拠が 0 件"],
    ["insufficient_evidence", undefined, "根拠が不足"],
    ["low_confidence", 1, "確信度が低い"],
  ])("uses the evidence count only for evidence reasons", (reason, evidenceCount, expected) => {
    expect(reasonLabel(reason, evidenceCount)).toBe(expected);
  });
});
