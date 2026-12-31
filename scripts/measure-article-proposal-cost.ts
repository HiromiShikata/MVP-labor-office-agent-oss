import { mkdir, readFile, writeFile } from "node:fs/promises";
import { ARTICLE_PROPOSAL_MODEL } from "../src/domain/consultation/article-proposal";
import { costPerCaseUsd } from "../src/eval/anthropic-list-prices";
import { EVAL_CASE_SET_PATHS } from "../src/eval/eval-case-sets";
import { proposeArticles } from "../src/eval/propose-articles";
import { createClaudeCliProvider } from "../src/eval/providers/claude-cli-provider";

type EvalCase = { id: string; question: string };
const cases = JSON.parse(await readFile(EVAL_CASE_SET_PATHS.tuning, "utf8")) as EvalCase[];
const provider = createClaudeCliProvider({ model: ARTICLE_PROPOSAL_MODEL, workingDirectory: process.cwd() });
const measuredCases: Array<{ id: string; inputTokens?: number; outputTokens?: number; latency: number; failed: boolean }> = [];
for (const item of cases) {
  const started = performance.now();
  try {
    const proposal = await proposeArticles(provider, { subject: item.question, body: item.question });
    measuredCases.push({
      id: item.id,
      inputTokens: proposal.inputTokens,
      outputTokens: proposal.outputTokens,
      latency: performance.now() - started,
      failed: false,
    });
  } catch (error) {
    console.error(`Article proposal failure: ${error instanceof Error ? error.message : String(error)}`);
    measuredCases.push({ id: item.id, latency: performance.now() - started, failed: true });
  }
}
const usageCases = measuredCases.filter(
  (record): record is { id: string; inputTokens: number; outputTokens: number; latency: number; failed: boolean } =>
    typeof record.inputTokens === "number" && typeof record.outputTokens === "number",
);
const meanInputTokens = usageCases.length ? usageCases.reduce((sum, record) => sum + record.inputTokens, 0) / usageCases.length : null;
const meanOutputTokens = usageCases.length ? usageCases.reduce((sum, record) => sum + record.outputTokens, 0) / usageCases.length : null;
const costPerCase =
  meanInputTokens === null || meanOutputTokens === null
    ? null
    : costPerCaseUsd({ model: ARTICLE_PROPOSAL_MODEL, inputTokens: meanInputTokens, outputTokens: meanOutputTokens });
const result = {
  model: ARTICLE_PROPOSAL_MODEL,
  set: "tuning",
  generatedAt: new Date().toISOString(),
  caseCount: measuredCases.length,
  failureCount: measuredCases.filter((record) => record.failed).length,
  meanInputTokens,
  meanOutputTokens,
  costPerCaseUsd: costPerCase,
  cases: measuredCases,
};
await mkdir("eval/results", { recursive: true });
await writeFile("eval/results/article-proposal-cost.json", `${JSON.stringify(result, null, 2)}\n`);
