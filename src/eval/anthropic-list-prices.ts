import { ANTHROPIC_LIST_PRICES_USD_PER_MTOK } from "../domain/ai/anthropic-list-prices";

export { ANTHROPIC_LIST_PRICES_USD_PER_MTOK } from "../domain/ai/anthropic-list-prices";
export function costPerCaseUsd(input: { model: string; inputTokens: number; outputTokens: number }): number {
  const prices = ANTHROPIC_LIST_PRICES_USD_PER_MTOK[input.model];
  if (!prices) throw new Error(`Unknown Anthropic model: ${input.model}`);
  return (input.inputTokens * prices.input + input.outputTokens * prices.output) / 1_000_000;
}
export function monthlyCostUsd(input: { costPerCaseUsd: number; casesPerMonth: number }): number {
  return input.costPerCaseUsd * input.casesPerMonth;
}
