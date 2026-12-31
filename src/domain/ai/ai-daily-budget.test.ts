import { describe, expect, it } from "vitest";
import { canSpendNeurons, convertTokensToMicroUsd, convertTokensToNeurons, WORKERS_AI_FREE_DAILY_NEURONS } from "./ai-daily-budget";
import { CONSULTATION_MAX_INPUT_TOKENS, CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "./workers-ai-consultation-model";

describe("canSpendNeurons", () => {
  const cases = [
    { name: "allows spending exactly to the daily limit", input: { usedTodayNeurons: 9000, requestedNeurons: 1000, dailyLimitNeurons: 10000 }, expected: true },
    { name: "rejects spending beyond the daily limit", input: { usedTodayNeurons: 9001, requestedNeurons: 1000, dailyLimitNeurons: 10000 }, expected: false },
    { name: "allows zero usage", input: { usedTodayNeurons: 0, requestedNeurons: 0, dailyLimitNeurons: 10000 }, expected: true },
    { name: "rejects a negative request", input: { usedTodayNeurons: 0, requestedNeurons: -1, dailyLimitNeurons: 10000 }, expectedError: true },
  ];

  it.each(cases)("$name", ({ input, expected, expectedError }) => {
    if (expectedError) expect(() => canSpendNeurons(input)).toThrow(Error);
    else expect(canSpendNeurons(input)).toBe(expected);
  });
});

describe("convertTokensToMicroUsd", () => {
  it.each([
    { model: "claude-opus-5-5", inputTokens: 3000, outputTokens: 700, expected: 26000 },
    { model: "claude-sonnet-5-5", inputTokens: 1, outputTokens: 1, expected: 12 },
    { model: "claude-haiku-5-5", inputTokens: 1, outputTokens: 1, expected: 1 },
  ])("converts $model tokens", ({ model, inputTokens, outputTokens, expected }) => {
    expect(convertTokensToMicroUsd({ model, inputTokens, outputTokens })).toBe(expected);
  });

  it.each([
    { model: "unknown", inputTokens: 1, outputTokens: 1 },
    { model: "claude-opus-5-5", inputTokens: -1, outputTokens: 1 },
    { model: "claude-opus-5-5", inputTokens: 1, outputTokens: -1 },
  ])("rejects invalid token input", (input) => expect(() => convertTokensToMicroUsd(input)).toThrow());
});

describe("Workers AI model and budget", () => {
  const cases = [
    { model: "@cf/google/gemma-4-26b-a4b-it", inputTokens: 1_000_000, outputTokens: 0, expected: 9091 },
    { model: "@cf/google/gemma-4-26b-a4b-it", inputTokens: 0, outputTokens: 1_000_000, expected: 27273 },
    { model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", inputTokens: 1_000_000, outputTokens: 0, expected: 26668 },
    { model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", inputTokens: 0, outputTokens: 1_000_000, expected: 204805 },
    { model: "@cf/mistralai/mistral-small-3.1-24b-instruct", inputTokens: 1_000_000, outputTokens: 0, expected: 31876 },
    { model: "@cf/mistralai/mistral-small-3.1-24b-instruct", inputTokens: 0, outputTokens: 1_000_000, expected: 50488 },
    { model: "@cf/openai/gpt-oss-120b", inputTokens: 1_000_000, outputTokens: 0, expected: 31818 },
    { model: "@cf/openai/gpt-oss-120b", inputTokens: 0, outputTokens: 1_000_000, expected: 68182 },
  ];

  it("uses the Gemma consultation model", () => {
    expect(WORKERS_AI_CONSULTATION_MODEL).toBe("@cf/google/gemma-4-26b-a4b-it");
  });
  it.each(cases)("converts $model tokens", ({ model, inputTokens, outputTokens, expected }) => {
    expect(convertTokensToNeurons({ model, inputTokens, outputTokens })).toBe(expected);
  });
  it("rejects Qwen", () => {
    expect(() => convertTokensToNeurons({ model: "@cf/qwen/qwen3-30b-a3b-fp8", inputTokens: 1, outputTokens: 1 })).toThrow(Error);
  });
  it("keeps the maximum consultation reservation within the free allowance", () => {
    const reservation = convertTokensToNeurons({
      model: WORKERS_AI_CONSULTATION_MODEL,
      inputTokens: CONSULTATION_MAX_INPUT_TOKENS,
      outputTokens: CONSULTATION_MAX_OUTPUT_TOKENS,
    });
    expect(reservation).toBe(101);
    expect(WORKERS_AI_FREE_DAILY_NEURONS).toBe(10000);
    expect(canSpendNeurons({ usedTodayNeurons: 0, requestedNeurons: reservation, dailyLimitNeurons: WORKERS_AI_FREE_DAILY_NEURONS })).toBe(true);
    expect(CONSULTATION_MAX_INPUT_TOKENS).toBeGreaterThan(0);
    expect(CONSULTATION_MAX_OUTPUT_TOKENS).toBeGreaterThan(0);
    expect(Number.isInteger(CONSULTATION_MAX_INPUT_TOKENS)).toBe(true);
    expect(Number.isInteger(CONSULTATION_MAX_OUTPUT_TOKENS)).toBe(true);
  });
});
