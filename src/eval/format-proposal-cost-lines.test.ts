import { describe, expect, it } from "vitest";
import { formatProposalCostLine, totalCostPerCaseUsd } from "./format-model-eval-summary";

describe("proposal cost summary formatting", () => {
  it("adds proposal and answer cost", () => {
    expect(totalCostPerCaseUsd(0.12, 0.03)).toBe("0.15");
    expect(formatProposalCostLine({ model: "claude-sonnet-5-5", set: "tuning", meanInputTokens: 100, meanOutputTokens: 20, costPerCaseUsd: 0.03 })).toContain(
      "cost per case USD 0.03",
    );
  });

  it("shows n/a when proposal cost is unavailable", () => {
    expect(totalCostPerCaseUsd(0.12, null)).toBe("n/a");
    expect(formatProposalCostLine(undefined)).toContain("cost per case USD n/a");
  });
});
