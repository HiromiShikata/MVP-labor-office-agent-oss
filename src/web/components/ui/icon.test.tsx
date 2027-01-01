import { describe, expect, it } from "vitest";
import { reasonIconName } from "./icon";

describe("reasonIconName", () => {
  it.each([
    ["low_confidence", "lowConfidence"],
    ["insufficient_evidence", "insufficientEvidence"],
    ["missing_evidence", "missingEvidence"],
    ["contradiction", "contradiction"],
    ["forbidden_category", "forbiddenCategory"],
    ["invalid_model_output", "invalidModelOutput"],
    ["evidence_search_failed", "evidenceSearchFailed"],
    ["ai_budget_exhausted", "aiBudgetExhausted"],
  ])("maps %s to its distinct icon", (reason, expected) => {
    expect(reasonIconName(reason)).toBe(expected);
  });

  it("uses the generic reason icon for an unknown reason", () => {
    expect(reasonIconName("unknown_reason")).toBe("reason");
  });
});
