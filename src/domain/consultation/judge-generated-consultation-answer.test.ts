import { describe, expect, it } from "vitest";
import type { ConsultationAnswer, EvidenceForAnswer } from "./consultation-answer-generator";
import { judgeGeneratedConsultationAnswer } from "./judge-generated-consultation-answer";

const evidence: EvidenceForAnswer[] = [
  { id: "e1", title: "法令", locator: "1", body: "本文" },
  { id: "e2", title: "通達", locator: "2", body: "本文" },
];
const answer = (overrides: Partial<ConsultationAnswer> = {}): ConsultationAnswer => ({
  body: "一般的な説明",
  confidence: 0.95,
  citedEvidenceIds: ["e1", "e2", "missing"],
  hasContradiction: false,
  forbiddenCategories: [],
  singleClearArticle: false,
  ...overrides,
});

describe("judgeGeneratedConsultationAnswer", () => {
  const cases = [
    { name: "auto answers with two valid citations", input: answer(), expectedDisposition: "auto_answered", expectedReasons: [] },
    {
      name: "auto answers with one clear article",
      input: answer({ citedEvidenceIds: ["e1"], singleClearArticle: true }),
      expectedDisposition: "auto_answered",
      expectedReasons: [],
    },
    {
      name: "reports every failed condition",
      input: answer({ confidence: 0.91, citedEvidenceIds: ["missing"], hasContradiction: true, forbiddenCategories: ["litigation_outlook"] }),
      expectedDisposition: "needs_review",
      expectedReasons: ["low_confidence", "insufficient_evidence", "contradiction", "forbidden_category"],
    },
    {
      name: "uses supplied categories instead of recomputing them",
      input: answer({ citedEvidenceIds: ["e1", "e2"], body: "勤務態度を理由とする解雇は有効ですか", forbiddenCategories: ["custom"] }),
      expectedDisposition: "needs_review",
      expectedReasons: ["forbidden_category"],
    },
  ];

  it.each(cases)("$name", ({ input, expectedDisposition, expectedReasons }) => {
    const result = judgeGeneratedConsultationAnswer({ answer: input, subject: "相談", body: "本文", evidence });
    expect(result.disposition).toBe(expectedDisposition);
    expect(result.reasons).toEqual(expectedReasons);
    expect(result.answer.citedEvidenceIds.every((id) => evidence.some((item) => item.id === id))).toBe(true);
    expect(result.answer.citedEvidenceIds).not.toContain("missing");
  });

  it("classifies forbidden categories from the question instead of the answer", () => {
    const result = judgeGeneratedConsultationAnswer({
      answer: answer({ body: "訴訟の勝敗について説明します", citedEvidenceIds: ["e1"], singleClearArticle: true }),
      subject: "有給休暇の付与日数",
      body: "有給休暇の付与日数",
      evidence,
    });
    expect(result.disposition).toBe("auto_answered");
    expect(result.reasons).toEqual([]);
  });

  it("requires review when the question contains a forbidden category", () => {
    const result = judgeGeneratedConsultationAnswer({
      answer: answer({ body: "一般的な説明", citedEvidenceIds: ["e1"], singleClearArticle: true }),
      subject: "訴訟の進め方",
      body: "手続を教えてください",
      evidence,
    });
    expect(result.disposition).toBe("needs_review");
    expect(result.reasons).toEqual(["forbidden_category"]);
  });

  it("normalizes topic without changing disposition", () => {
    const result = judgeGeneratedConsultationAnswer({
      answer: { ...answer(), topic: "未定義の分類" } as ConsultationAnswer,
      subject: "相談",
      body: "本文",
      evidence,
    });
    expect((result.answer as ConsultationAnswer & { topic?: string }).topic).toBe("その他");
    expect(result.disposition).toBe("auto_answered");
  });
});
