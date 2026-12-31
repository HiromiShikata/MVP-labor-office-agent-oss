import { describe, expect, it } from "vitest";
import { clientReviewNotice, consultationSubmittedNotice } from "./client-consultation-notice";

describe("clientReviewNotice", () => {
  it.each([
    [["ai_budget_exhausted"], "今日は AI による回答を止めているため、社労士が確認して返信します。"],
    [["invalid_model_output"], "AI が回答を作れなかったため、社労士が確認して返信します。"],
    [["evidence_search_failed"], "AI が回答を作れなかったため、社労士が確認して返信します。"],
    [["insufficient_evidence"], "関連する条文が見つからなかったため、社労士が確認して返信します。"],
    [["missing_evidence"], "関連する条文が見つからなかったため、社労士が確認して返信します。"],
    [[], "社労士が内容を確認して返信します。"],
    [undefined, "社労士が内容を確認して返信します。"],
  ])("maps %s to a client-facing next step", (reasons, expected) => {
    expect(clientReviewNotice(reasons)).toBe(expected);
  });
  it("uses the required first-match order", () => {
    expect(clientReviewNotice(["insufficient_evidence", "invalid_model_output", "ai_budget_exhausted"])).toBe(
      "今日は AI による回答を止めているため、社労士が確認して返信します。",
    );
  });
  it("adds a submission notice only when the daily quota stopped AI", () => {
    expect(consultationSubmittedNotice(["ai_budget_exhausted"])).toBe(
      "相談を受け付けました。今日は AI による回答を止めているため、社労士が確認して返信します。",
    );
    expect(consultationSubmittedNotice(["invalid_model_output"])).toBe("相談を受け付けました。");
  });
});
