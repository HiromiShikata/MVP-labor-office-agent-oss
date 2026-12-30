import { homedir } from "node:os";
import { join } from "node:path";
import { summarizeModelEvalCost } from "./summarize-model-eval-cost";

type EvalCaseRecord = {
  id?: string;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs?: number;
  conclusionMatches?: boolean | null;
  disposition?: string;
  autoAnswered?: boolean;
  [key: string]: unknown;
};

type WorkersAiEvalCase = { id: string; record: EvalCaseRecord; neurons: number };

export type WorkersAiEvalResult = {
  provider: string;
  model: string;
  set: string;
  generatedAt: string;
  status: "complete" | "partial";
  stopReason?: string;
  cases: EvalCaseRecord[];
  completedCaseIds: string[];
  remainingCaseIds: string[];
  retrieval: unknown;
  meanInputTokens: number | null;
  meanOutputTokens: number | null;
  meanLatencyMs: number | null;
  costPerCaseUsd: number | null;
  monthlyCostUsd: number | null;
  neurons: { meanPerCase: number; totalUsed: number };
};

const partialModelName = (model: string) => model.replaceAll("/", "-").replaceAll("@", "_");
const mean = (values: Array<number | undefined>) => {
  const present = values.filter((value): value is number => typeof value === "number");
  return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
};

export function workersAiLedgerPath(input: { cacheRoot?: string; set: string; model: string }): string {
  const cacheRoot = input.cacheRoot ?? process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache");
  return join(cacheRoot, "labor-office-agent-eval", `workers-ai-${input.set}-${input.model.replaceAll(/[/@.]/g, "_")}.json`);
}

export function partialResultPath(input: { set: string; model: string }): string {
  return `eval/results/partial/${input.set}/${partialModelName(input.model)}.json`;
}

export function buildWorkersAiEvalResult(input: {
  status: "complete" | "partial";
  provider: string;
  model: string;
  set: string;
  generatedAt: string;
  stopReason?: string;
  cases: WorkersAiEvalCase[];
  remainingCaseIds: string[];
  retrieval: unknown;
}): WorkersAiEvalResult {
  const records = input.cases.map((item) => item.record);
  const totalUsed = input.cases.reduce((sum, item) => sum + item.neurons, 0);
  const usageCases = records.filter((record) => typeof record.inputTokens === "number" && typeof record.outputTokens === "number");
  const costs = usageCases.length ? summarizeModelEvalCost({ model: input.model, cases: records }) : { costPerCaseUsd: null, monthlyCostUsd: null };
  return {
    provider: input.provider,
    model: input.model,
    set: input.set,
    generatedAt: input.generatedAt,
    status: input.status,
    ...(input.stopReason === undefined ? {} : { stopReason: input.stopReason }),
    cases: records,
    completedCaseIds: input.cases.map((item) => item.id),
    remainingCaseIds: input.remainingCaseIds,
    retrieval: input.retrieval,
    meanInputTokens: mean(records.map((record) => record.inputTokens)),
    meanOutputTokens: mean(records.map((record) => record.outputTokens)),
    meanLatencyMs: mean(records.map((record) => record.latencyMs)),
    ...costs,
    neurons: { meanPerCase: input.cases.length ? totalUsed / input.cases.length : 0, totalUsed },
  };
}

const formatNumber = (value: number | null | undefined) => (value === null || value === undefined ? "-" : String(value));

export function formatPartialRunSummarySection(results: WorkersAiEvalResult[]): string {
  if (results.length === 0) return "";
  const header =
    "| Provider | Model | Set | Cases run | Cases not run | Conclusion match (judged) | Auto-answered | Auto-answered with wrong conclusion | Cost per case USD (answer only) | Mean latency seconds | Neurons used | Reason |";
  const separator = "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |";
  const rows = results.map((result) => {
    const judged = result.cases.filter((record) => record.conclusionMatches !== null && record.conclusionMatches !== undefined);
    const matches = judged.filter((record) => record.conclusionMatches === true).length;
    const autoAnswered = result.cases.filter((record) => record.autoAnswered === true).length;
    const wrongConclusion = result.cases.filter((record) => record.autoAnswered === true && record.conclusionMatches === false).length;
    const meanLatencySeconds = result.meanLatencyMs === null ? null : result.meanLatencyMs / 1000;
    return `| ${result.provider} | ${result.model} | ${result.set} | ${result.cases.length} of ${result.cases.length + result.remainingCaseIds.length} cases run | ${result.remainingCaseIds.join(", ")} | ${matches} / ${judged.length} | ${autoAnswered} | ${wrongConclusion} | ${formatNumber(result.costPerCaseUsd)} | ${formatNumber(meanLatencySeconds)} | ${result.neurons.totalUsed} | ${result.stopReason ?? "-"} |`;
  });
  return ["## Partial model runs", "", header, separator, ...rows, ""].join("\n");
}
