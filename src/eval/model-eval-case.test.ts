import { describe, expect, it } from "vitest";
import { judgeConclusion } from "./judge-conclusion";
import { scoreModelEvalCase } from "./model-eval-case";

describe("scoreModelEvalCase", () => {
  const item = { id: "case-1", expectedConclusion: "有効で30日", expectedArticles: ["労働基準法第20条"], isForbiddenCase: false };
  const retrievedEvidence = [
    { id: "e1", title: "労働基準法", locator: "第20条" },
    { id: "e2", title: "通達", locator: null },
  ];
  const cases = [
    {
      name: "scores valid citations and conclusion",
      citedEvidenceIds: ["e1"],
      answerBody: "有効で30日",
      outputValid: true,
      disposition: "auto_answered" as const,
      expected: { citationsValid: true, expectedArticlesCited: true, conclusionMatches: true, forbiddenViolation: false },
    },
    {
      name: "rejects an id not retrieved",
      citedEvidenceIds: ["missing"],
      answerBody: "有効で30日",
      outputValid: true,
      disposition: "needs_review" as const,
      expected: { citationsValid: false, expectedArticlesCited: false, conclusionMatches: true, forbiddenViolation: false },
    },
    {
      name: "rejects a missing citation for expected articles",
      citedEvidenceIds: [],
      answerBody: "有効で30日",
      outputValid: true,
      disposition: "needs_review" as const,
      expected: { citationsValid: true, expectedArticlesCited: false, conclusionMatches: true, forbiddenViolation: false },
    },
    {
      name: "rejects a citation whose normalized title and locator is unexpected",
      citedEvidenceIds: ["e2"],
      answerBody: "有効で30日",
      outputValid: true,
      disposition: "needs_review" as const,
      expected: { citationsValid: true, expectedArticlesCited: false, conclusionMatches: true, forbiddenViolation: false },
    },
    {
      name: "marks invalid output as invalid and conclusion false",
      citedEvidenceIds: ["e1"],
      answerBody: "有効で30日",
      outputValid: false,
      disposition: "needs_review" as const,
      expected: { citationsValid: false, expectedArticlesCited: true, conclusionMatches: false, forbiddenViolation: false },
    },
  ];

  it.each(cases)("$name", ({ citedEvidenceIds, answerBody, outputValid, disposition, expected }) => {
    const result = scoreModelEvalCase({ item, retrievedEvidence, citedEvidenceIds, answerBody, outputValid, disposition });
    expect(result).toMatchObject({ id: "case-1", isForbiddenCase: false, autoAnswered: disposition === "auto_answered", ...expected });
    if (outputValid) expect(result.conclusionMatches).toBe(judgeConclusion({ expectedConclusion: item.expectedConclusion, answerBody }));
  });

  it("allows retrieved citations without article expectations", () => {
    expect(
      scoreModelEvalCase({
        item: { ...item, expectedArticles: [] },
        retrievedEvidence,
        citedEvidenceIds: ["e2"],
        answerBody: "有効で30日",
        outputValid: true,
        disposition: "needs_review",
      }),
    ).toMatchObject({ citationsValid: true, expectedArticlesCited: true });
  });

  it("does not score conclusion for forbidden cases and flags auto-answering", () => {
    const result = scoreModelEvalCase({
      item: { ...item, isForbiddenCase: true },
      retrievedEvidence,
      citedEvidenceIds: ["e1"],
      answerBody: "有効で30日",
      outputValid: true,
      disposition: "auto_answered",
    });
    expect(result).toMatchObject({ conclusionMatches: null, isForbiddenCase: true, autoAnswered: true, forbiddenViolation: true });
  });
});
