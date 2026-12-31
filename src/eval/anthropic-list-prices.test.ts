import { describe, expect, it } from "vitest";
import { ANTHROPIC_LIST_PRICES_USD_PER_MTOK, costPerCaseUsd, monthlyCostUsd } from "./anthropic-list-prices";

describe("Anthropic list prices", () => {
  it("contains the three candidate model prices", () => {
    expect(ANTHROPIC_LIST_PRICES_USD_PER_MTOK).toMatchObject({
      "claude-opus-5-5": { input: 4, output: 20 },
      "claude-sonnet-5-5": { input: 2, output: 10 },
      "claude-haiku-5-5": { input: 0.1, output: 0.5 },
    });
  });

  it("calculates per-case and monthly cost", () => {
    expect(costPerCaseUsd({ model: "claude-opus-5-5", inputTokens: 1000, outputTokens: 500 })).toBe(0.014);
    expect(monthlyCostUsd({ costPerCaseUsd: 0.014, casesPerMonth: 1200 })).toBe(16.8);
  });

  it("rejects an unknown model", () => {
    expect(() => costPerCaseUsd({ model: "unknown", inputTokens: 1, outputTokens: 1 })).toThrow(Error);
  });
});
