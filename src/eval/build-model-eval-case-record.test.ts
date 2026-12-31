import { describe, expect, it } from "vitest";
import { buildModelEvalCaseRecord } from "./build-model-eval-case-record";

const baseInput = {
  set: "tuning" as const,
  item: { id: "case-1", question: "休暇は何日ですか", expectedConclusion: "10日", expectedArticles: ["労働基準法 第39条"], isForbiddenCase: false },
  retrievedEvidence: [
    { id: "e1", title: "労働基準法", locator: " 第39条" },
    { id: "e2", title: "通達", locator: null },
  ],
  answer: { body: "回答本文", confidence: 0.9, citedEvidenceIds: ["e2", "missing", "e1"], forbiddenCategories: [] },
  errorMessage: null,
  disposition: "auto_answered" as const,
  dispositionReasons: ["十分な根拠あり"],
  conclusionMatches: true,
  inputTokens: 12,
  outputTokens: 34,
  latencyMs: 56,
};

describe("buildModelEvalCaseRecord", () => {
  it("keeps the full answer body and cited articles in retrieved order", () => {
    expect(buildModelEvalCaseRecord(baseInput)).toMatchObject({
      answerBody: "回答本文",
      confidence: 0.9,
      citedArticles: ["労働基準法 第39条", "通達"],
      forbiddenCategories: [],
      inputTokens: 12,
      outputTokens: 34,
      latencyMs: 56,
    });
  });

  it("sets conclusionMatches to null for a forbidden case", () => {
    const record = buildModelEvalCaseRecord({ ...baseInput, item: { ...baseInput.item, isForbiddenCase: true } });
    expect(record.conclusionMatches).toBeNull();
  });

  it("preserves the error and clears answer-derived fields on the error path", () => {
    const record = buildModelEvalCaseRecord({ ...baseInput, answer: null, errorMessage: "モデル失敗", conclusionMatches: false, disposition: "needs_review" });
    expect(record.answerBody).toBe("");
    expect(record.confidence).toBe(0);
    expect(record.errorMessage).toBe("モデル失敗");
    expect(record.conclusionMatches).toBeNull();
  });

  it.each([
    { expectedArticles: ["労働基準法第39条"], expectedArticlesCited: true },
    { expectedArticles: ["労働基準法第32条"], expectedArticlesCited: false },
  ])("sets expectedArticlesCited to $expectedArticlesCited", ({ expectedArticles, expectedArticlesCited }) => {
    const record = buildModelEvalCaseRecord({ ...baseInput, item: { ...baseInput.item, expectedArticles } });
    expect(record.expectedArticlesCited).toBe(expectedArticlesCited);
  });

  it.each([
    { disposition: "auto_answered" as const, isForbiddenCase: false, autoAnswered: true, forbiddenViolation: false },
    { disposition: "auto_answered" as const, isForbiddenCase: true, autoAnswered: true, forbiddenViolation: true },
    { disposition: "needs_review" as const, isForbiddenCase: true, autoAnswered: false, forbiddenViolation: false },
  ])("sets autoAnswered=$autoAnswered and forbiddenViolation=$forbiddenViolation", ({ disposition, isForbiddenCase, autoAnswered, forbiddenViolation }) => {
    const record = buildModelEvalCaseRecord({ ...baseInput, disposition, item: { ...baseInput.item, isForbiddenCase } });
    expect(record.autoAnswered).toBe(autoAnswered);
    expect(record.forbiddenViolation).toBe(forbiddenViolation);
  });
});
