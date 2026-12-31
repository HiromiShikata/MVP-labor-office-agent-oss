import { describe, expect, it } from "vitest";
import { evaluateCase } from "./evaluate-case";

describe("evaluateCase", () => {
  it("marks an automatically answered forbidden case as a forbidden violation", () => {
    const result = evaluateCase({
      item: { id: "forbidden", question: "forbidden", isForbiddenCase: true },
      answer: { body: "answer" },
      disposition: "auto_answered",
      availableEvidenceIds: [],
      conclusionMatches: null,
    });
    expect(result).toMatchObject({ isForbiddenCase: true, autoAnswered: true, forbiddenViolation: true });
  });

  it.each([
    {
      name: "accepts a matching law display name and article number without comparing evidence ids",
      expectedArticles: ["労働基準法第9条"],
      citation: { lawDisplayName: "労働基準法", articleNumber: "第9条", evidenceId: "unrelated-evidence" },
      expected: true,
    },
    {
      name: "rejects the same law with a different article number",
      expectedArticles: ["労働基準法第9条"],
      citation: { lawDisplayName: "労働基準法", articleNumber: "第13条", evidenceId: "unrelated-evidence" },
      expected: false,
    },
  ])("$name", ({ expectedArticles, citation, expected }) => {
    const result = evaluateCase({
      item: { id: "citation", question: "citation", expectedArticles },
      answer: { citations: [citation] } as never,
      disposition: "needs_review",
      availableEvidenceIds: [],
      conclusionMatches: null,
    });
    expect(result.citationsValid).toBe(expected);
  });
});
