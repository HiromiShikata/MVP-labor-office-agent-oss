import { workersAiCostPerCaseUsd } from "../domain/ai/workers-ai-rates";
import { costPerCaseUsd, monthlyCostUsd } from "./anthropic-list-prices";

export function summarizeModelEvalCost(input: { model: string; cases: Array<{ inputTokens?: number; outputTokens?: number }> }) {
  const usageCases = input.cases.filter(
    (record): record is { inputTokens: number; outputTokens: number } => typeof record.inputTokens === "number" && typeof record.outputTokens === "number",
  );
  if (usageCases.length === 0) throw new Error("Model evaluation cases contain no complete token usage");
  const meanInputTokens = usageCases.reduce((sum, record) => sum + record.inputTokens, 0) / usageCases.length;
  const meanOutputTokens = usageCases.reduce((sum, record) => sum + record.outputTokens, 0) / usageCases.length;
  const costPerCase = input.model.startsWith("@cf/")
    ? workersAiCostPerCaseUsd({ model: input.model, inputTokens: meanInputTokens, outputTokens: meanOutputTokens })
    : costPerCaseUsd({ model: input.model, inputTokens: meanInputTokens, outputTokens: meanOutputTokens });
  const monthlyCost = monthlyCostUsd({ costPerCaseUsd: costPerCase, casesPerMonth: 1200 });
  return { costPerCaseUsd: costPerCase, monthlyCostUsd: Number(monthlyCost.toFixed(12)) };
}
