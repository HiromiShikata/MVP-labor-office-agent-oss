import { describe, expect, it } from "vitest";
import { summarizeModelEvalCost } from "./summarize-model-eval-cost";

describe("summarizeModelEvalCost", () => {
  const cases = [
    { model: "claude-opus-5-5", expected: { costPerCaseUsd: 0.018, monthlyCostUsd: 21.6 } },
    { model: "claude-sonnet-5-5", expected: { costPerCaseUsd: 0.009, monthlyCostUsd: 10.8 } },
    { model: "claude-haiku-5-5", expected: { costPerCaseUsd: 0.00045, monthlyCostUsd: 0.54 } },
  ];

  it.each(cases)("calculates the mean token cost for $model", ({ model, expected }) => {
    expect(
      summarizeModelEvalCost({
        model,
        cases: [{ inputTokens: 3000, outputTokens: 700 }, { inputTokens: 1000, outputTokens: 300 }, { inputTokens: 999 }, { outputTokens: 999 }],
      }),
    ).toEqual(expected);
  });

  it.each([
    { name: "unknown model", model: "unknown", cases: [{ inputTokens: 1, outputTokens: 1 }] },
    { name: "no token usage", model: "claude-opus-5-5", cases: [] },
  ])("throws when $name", ({ model, cases: modelCases }) => {
    expect(() => summarizeModelEvalCost({ model, cases: modelCases })).toThrow(Error);
  });
});

it("prices Workers AI cases with the Workers AI rates", () => {
  const costPerCaseUsd = (2000 * 0.293 + 500 * 2.253) / 1e6;
  const summary = summarizeModelEvalCost({
    model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
    cases: [
      { inputTokens: 3000, outputTokens: 700 },
      { inputTokens: 1000, outputTokens: 300 },
    ],
  });
  expect(summary.costPerCaseUsd).toBeCloseTo(costPerCaseUsd, 9);
  expect(summary.monthlyCostUsd).toBeCloseTo(1200 * costPerCaseUsd, 6);
});
