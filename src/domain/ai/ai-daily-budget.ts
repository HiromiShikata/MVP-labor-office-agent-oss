export type AiDailyBudgetInput = { usedTodayNeurons: number; requestedNeurons: number; dailyLimitNeurons: number };
export function canSpendNeurons(input: AiDailyBudgetInput): boolean {
  if (input.requestedNeurons < 0) throw new Error("requestedNeurons must not be negative");
  return input.usedTodayNeurons + input.requestedNeurons <= input.dailyLimitNeurons;
}
const workersAiNeuronRatesPerMillionTokens: Record<string, { input: number; output: number }> = {
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { input: 26668, output: 204805 },
  "@cf/google/gemma-4-26b-a4b-it": { input: 9091, output: 27273 },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { input: 31876, output: 50488 },
  "@cf/openai/gpt-oss-120b": { input: 31818, output: 68182 },
};
export const WORKERS_AI_FREE_DAILY_NEURONS = 10_000;
export function convertTokensToNeurons(input: { model: string; inputTokens: number; outputTokens: number }): number {
  const rates = workersAiNeuronRatesPerMillionTokens[input.model];
  if (!rates) throw new Error(`Unknown Workers AI model: ${input.model}`);
  if (input.inputTokens < 0 || input.outputTokens < 0) throw new Error("Token counts must not be negative");
  return Math.ceil((input.inputTokens * rates.input + input.outputTokens * rates.output) / 1_000_000);
}
export const ANTHROPIC_DAILY_LIMIT_MICRO_USD = 110_000;
export function convertTokensToMicroUsd(input: { model: string; inputTokens: number; outputTokens: number }): number {
  const prices = ANTHROPIC_LIST_PRICES_USD_PER_MTOK[input.model];
  if (!prices) throw new Error(`Unknown Anthropic model: ${input.model}`);
  if (input.inputTokens < 0 || input.outputTokens < 0) throw new Error("Token counts must not be negative");
  return Math.ceil(input.inputTokens * prices.input + input.outputTokens * prices.output);
}

import { ANTHROPIC_LIST_PRICES_USD_PER_MTOK } from "./anthropic-list-prices";
