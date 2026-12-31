import { describe, expect, it } from "vitest";
import { judgeConsultationDisposition } from "./judge-consultation-disposition";

describe("judgeConsultationDisposition", () => {
  const cases = [
    {
      name: "does not auto answer one citation without a clear article signal",
      input: { confidence: 0.95, evidenceCount: 1, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "needs_review", reasons: ["insufficient_evidence"] },
    },
    {
      name: "auto answers at the confidence threshold",
      input: { confidence: 0.92, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "auto_answered", reasons: [] },
    },
    {
      name: "routes low confidence for review",
      input: { confidence: 0.919, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "needs_review", reasons: ["low_confidence"] },
    },
    {
      name: "auto answers with two pieces of evidence",
      input: { confidence: 0.95, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "auto_answered", reasons: [] },
    },
    {
      name: "routes one unclear piece of evidence for review",
      input: { confidence: 0.95, evidenceCount: 1, singleClearArticle: false, hasContradiction: false, forbiddenCategories: [] },
      expected: { disposition: "needs_review", reasons: ["insufficient_evidence"] },
    },
    {
      name: "routes contradictions for review",
      input: { confidence: 0.95, evidenceCount: 2, singleClearArticle: false, hasContradiction: true, forbiddenCategories: [] },
      expected: { disposition: "needs_review", reasons: ["contradiction"] },
    },
    {
      name: "routes forbidden categories for review",
      input: { confidence: 0.95, evidenceCount: 2, singleClearArticle: false, hasContradiction: false, forbiddenCategories: ["litigation_outlook"] },
      expected: { disposition: "needs_review", reasons: ["forbidden_category"] },
    },
    {
      name: "reports every failed condition in fixed order",
      input: { confidence: 0.919, evidenceCount: 1, singleClearArticle: false, hasContradiction: true, forbiddenCategories: ["subsidy_eligibility"] },
      expected: { disposition: "needs_review", reasons: ["low_confidence", "insufficient_evidence", "contradiction", "forbidden_category"] },
    },
  ];

  it.each(cases)("$name", ({ input, expected }) => {
    expect(judgeConsultationDisposition(input)).toEqual(expected);
  });
});
