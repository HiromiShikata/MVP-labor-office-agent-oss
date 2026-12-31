import { describe, expect, it } from "vitest";
import { estimateCaseNeurons, isWithinDailyNeuronCeiling, neuronsForUsage, workersAiCostPerCaseUsd } from "./workers-ai-rates";

const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const gemmaModel = "@cf/google/gemma-4-26b-a4b-it";

describe("Workers AI rates", () => {
  it("calculates Gemma neurons for one million input tokens", () => {
    expect(neuronsForUsage({ model: gemmaModel, inputTokens: 1000000, outputTokens: 0 })).toBeCloseTo(9091, 3);
  });

  it("calculates Gemma neurons for one million output tokens", () => {
    expect(neuronsForUsage({ model: gemmaModel, inputTokens: 0, outputTokens: 1000000 })).toBeCloseTo(27273, 3);
  });

  it("calculates Gemma USD cost for one million input and one million output tokens", () => {
    expect(workersAiCostPerCaseUsd({ model: gemmaModel, inputTokens: 1000000, outputTokens: 1000000 })).toBeCloseTo(0.4, 9);
  });

  it.each([
    { inputTokens: 39, outputTokens: 2, expectedNeurons: 1.4497 },
    { inputTokens: 0, outputTokens: 0, expectedNeurons: 0 },
  ])("calculates neurons for $inputTokens input and $outputTokens output tokens", ({ inputTokens, outputTokens, expectedNeurons }) => {
    expect(neuronsForUsage({ model, inputTokens, outputTokens })).toBeCloseTo(expectedNeurons, 3);
  });

  it("estimates a case using the maximum output token allowance", () => {
    expect(estimateCaseNeurons({ model, inputTokens: 18360, maxOutputTokens: 1000 })).toBeCloseTo((18360 * 26668) / 1e6 + (1000 * 204805) / 1e6);
  });

  it.each([
    { usedNeurons: 8999, estimatedNeurons: 1, expected: true },
    { usedNeurons: 9000, estimatedNeurons: 0, expected: true },
    { usedNeurons: 8999.5, estimatedNeurons: 1, expected: false },
    { usedNeurons: 9000, estimatedNeurons: 0.5, expected: false },
    { usedNeurons: 0, estimatedNeurons: 9000, expected: true },
  ])("checks the daily neuron ceiling for $usedNeurons used and $estimatedNeurons estimated neurons", ({ usedNeurons, estimatedNeurons, expected }) => {
    expect(isWithinDailyNeuronCeiling({ usedNeurons, estimatedNeurons })).toBe(expected);
  });

  it("calculates Workers AI USD cost and rejects an unknown model", () => {
    expect(workersAiCostPerCaseUsd({ model, inputTokens: 1000, outputTokens: 1000 })).toBeCloseTo(0.293 / 1000 + 2.253 / 1000, 9);
    expect(() => workersAiCostPerCaseUsd({ model: "unknown", inputTokens: 1, outputTokens: 1 })).toThrow(/Unknown Workers AI model/);
  });
});
