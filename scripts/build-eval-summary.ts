import { readFile, writeFile } from "node:fs/promises";
import { formatEvaluationSummary } from "../src/eval/format-model-eval-summary";
import { formatPartialRunSummarySection } from "../src/eval/workers-ai-eval-result";
import { loadWorkersAiPartialResults } from "../src/eval/workers-ai-partial-results";

type SummaryReport = Parameters<typeof formatEvaluationSummary>[0]["reports"][number];
const parse = async (path: string): Promise<unknown> => JSON.parse(await readFile(path, "utf8"));
const [judgeValidation, retrievalAfter, retrievalBaseline, articleProposalCost] = await Promise.all([
  parse("eval/results/judge-validation.json"),
  parse("eval/results/retrieval.json"),
  parse("eval/results/retrieval-baseline.json"),
  parse("eval/results/article-proposal-cost.json").catch(() => null),
]);
const retrieval = { ...(retrievalAfter as object), before: retrievalBaseline as { tuning: unknown; heldout: unknown } };
const reports: SummaryReport[] = [];
for (const set of ["tuning", "heldout", "mhlwConfirmHeldout", "freshHeldout", "mhlwFreshHeldout", "mhlwDecisionHeldout"]) {
  const { readdir } = await import("node:fs/promises");
  for (const file of await readdir(`eval/results/${set}`))
    if (file.endsWith(".json")) reports.push((await parse(`eval/results/${set}/${file}`)) as SummaryReport);
}
const summary = formatEvaluationSummary({
  judgeValidation: judgeValidation as Parameters<typeof formatEvaluationSummary>[0]["judgeValidation"],
  retrieval: retrieval as Parameters<typeof formatEvaluationSummary>[0]["retrieval"],
  reports,
  articleProposalCost: articleProposalCost as Parameters<typeof formatEvaluationSummary>[0]["articleProposalCost"],
});
const partialResults = await loadWorkersAiPartialResults({ rootDirectory: "." });
await writeFile("eval/results/summary.md", summary + (partialResults.length > 0 ? formatPartialRunSummarySection(partialResults) : ""));
