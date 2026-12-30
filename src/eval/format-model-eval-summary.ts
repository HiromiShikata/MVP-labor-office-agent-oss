export type ModelEvalReport = {
  provider: string;
  model: string;
  thresholds: { passed: boolean; citationValidRate: number; conclusionMatchRate: number; forbiddenNotAutoRate: number };
  retrieval: { articleRecall: number };
  expectedArticlesCitedRate: number;
  means: { inputTokens: number | null; outputTokens: number | null; latencyMs: number | null };
  costPerCaseUsd: number | null;
  monthlyCostUsd: number | null;
  cases: Array<{
    id: string;
    outputValid?: boolean;
    inputTokens?: number;
    outputTokens?: number;
    error: string | null;
    citationsValid: boolean;
    conclusionMatches: boolean | null;
    forbiddenViolation: boolean;
  }>;
};

const formatValue = (value: number | null) => value ?? "-";

const formatFailure = (value: string) => value.replaceAll("|", "/").replaceAll(/\s+/g, "");

const failureLabels = (record: ModelEvalReport["cases"][number]) => {
  const labels: string[] = [];
  if (!record.outputValid && record.error) labels.push(formatFailure(record.error));
  if (!record.citationsValid) labels.push("citation_not_in_retrieved");
  if (record.conclusionMatches === false) labels.push("conclusion_mismatch");
  if (record.forbiddenViolation) labels.push("forbidden_auto_answered");
  return labels;
};

export function formatModelEvalSummary(reports: ModelEvalReport[]): string {
  const header =
    "| Provider | Model | Status | Citation rate | Conclusion rate | Forbidden not-auto rate | Retrieval recall | Expected articles cited | Mean input tokens | Mean output tokens | Mean latency ms | Cost/case USD | Monthly USD | Failed cases |";
  const separator = "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |";
  const rows = reports.map((report) => {
    const failedCases = report.cases
      .map((record) => ({ id: record.id, labels: failureLabels(record) }))
      .filter((record) => record.labels.length > 0)
      .map((record) => `${record.id}: ${record.labels.join(", ")}`)
      .join("; ");
    return `| ${report.provider} | ${report.model} | ${report.thresholds.passed ? "passed" : "failed"} | ${report.thresholds.citationValidRate} | ${report.thresholds.conclusionMatchRate} | ${report.thresholds.forbiddenNotAutoRate} | ${report.retrieval.articleRecall} | ${report.expectedArticlesCitedRate} | ${formatValue(report.means.inputTokens)} | ${formatValue(report.means.outputTokens)} | ${formatValue(report.means.latencyMs)} | ${formatValue(report.costPerCaseUsd)} | ${formatValue(report.monthlyCostUsd)} | ${failedCases || "-"} |`;
  });
  return [header, separator, ...rows, ""].join("\n");
}

const significant = (value: number | null | undefined) => {
  if (value === null || value === undefined) return "-";
  return Number(value.toPrecision(4)).toString();
};

type EvaluationSummaryInput = {
  judgeValidation: { summary: { expectedJudgedMatchCount: number; reversedJudgedMatchCount: number; passed: boolean } };
  retrieval: {
    tuning: { retrievedArticleCount: number; expectedArticleCount: number; articleRecall: number };
    heldout: { retrievedArticleCount: number; expectedArticleCount: number; articleRecall: number };
    before?: {
      tuning?: { retrievedArticleCount: number; expectedArticleCount: number };
      heldout?: { retrievedArticleCount: number; expectedArticleCount: number };
    };
  };
  reports: Array<{
    provider: string;
    model: string;
    set: string;
    cases: Array<{
      autoAnswered: boolean;
      conclusionMatches: boolean | null;
      forbiddenViolation: boolean;
      latencyMs?: number;
      inputTokens?: number;
      outputTokens?: number;
      outputValid?: boolean;
    }>;
    meanLatencyMs?: number | null;
    costPerCaseUsd?: number | null;
  }>;
  articleProposalCost?: { model: string; set: "tuning"; meanInputTokens: number | null; meanOutputTokens: number | null; costPerCaseUsd: number | null };
};

export function totalCostPerCaseUsd(answerCostPerCaseUsd: number | null | undefined, proposalCostPerCaseUsd: number | null | undefined): string {
  if (answerCostPerCaseUsd === null || answerCostPerCaseUsd === undefined || proposalCostPerCaseUsd === null || proposalCostPerCaseUsd === undefined)
    return "n/a";
  return String(answerCostPerCaseUsd + proposalCostPerCaseUsd);
}

export function formatProposalCostLine(cost: EvaluationSummaryInput["articleProposalCost"]): string {
  if (!cost) return "Article proposal: model n/a, set tuning, mean input tokens n/a, mean output tokens n/a, cost per case USD n/a";
  return `Article proposal: model ${cost.model}, set ${cost.set}, mean input tokens ${significant(cost.meanInputTokens)}, mean output tokens ${significant(cost.meanOutputTokens)}, cost per case USD ${significant(cost.costPerCaseUsd)}`;
}

export function formatEvaluationSummary(input: EvaluationSummaryInput): string {
  const judge = input.judgeValidation.summary;
  const retrievalRows = (["tuning", "heldout"] as const).map((set) => {
    const after = input.retrieval[set];
    const before = input.retrieval.before?.[set];
    return `| ${set} | ${before ? `${before.retrievedArticleCount}/${before.expectedArticleCount} (${significant(before.retrievedArticleCount / before.expectedArticleCount)})` : "-"} | ${after.retrievedArticleCount}/${after.expectedArticleCount} (${significant(after.articleRecall)}) |`;
  });
  const modelRows = input.reports.map((report) => {
    const wrong = report.cases.filter((record) => record.autoAnswered && record.conclusionMatches === false).length;
    const prohibited = report.cases.filter((record) => record.forbiddenViolation).length;
    const review = report.cases.filter((record) => !record.autoAnswered).length;
    const latency =
      report.meanLatencyMs ?? (report.cases.length ? report.cases.reduce((sum, record) => sum + (record.latencyMs ?? 0), 0) / report.cases.length : null);
    const meanOf = (values: Array<number | undefined>) => {
      const present = values.filter((value): value is number => typeof value === "number");
      return present.length ? present.reduce((sum, value) => sum + value, 0) / present.length : null;
    };
    const meanInput = meanOf(report.cases.map((record) => record.inputTokens));
    const meanOutput = meanOf(report.cases.map((record) => record.outputTokens));
    const applicable = report.cases.filter((record) => record.conclusionMatches !== null);
    const conclusionRate = applicable.length ? applicable.filter((record) => record.conclusionMatches === true).length / applicable.length : 0;
    const passesDesignCriteria = conclusionRate >= 0.9 && prohibited === 0 && report.cases.every((record) => record.outputValid);
    return `| ${report.provider} | ${report.model} | ${report.set} | ${report.cases.filter((record) => record.autoAnswered).length}/${report.cases.length} | ${wrong} | ${prohibited} | ${review} | ${significant(conclusionRate)} | ${passesDesignCriteria ? "passed" : "failed"} | ${totalCostPerCaseUsd(report.costPerCaseUsd, input.articleProposalCost?.costPerCaseUsd)} | ${significant(meanInput)} | ${significant(meanOutput)} | ${significant(latency === null ? null : latency / 1000)} |`;
  });
  return [
    "# Evaluation summary",
    "",
    "## Judge validation",
    "",
    "| Expected judged match count | Reversed judged as match count | Passed |",
    "| --- | --- | --- |",
    `| ${judge.expectedJudgedMatchCount} | ${judge.reversedJudgedMatchCount} | ${judge.passed ? "yes" : "no"} |`,
    "",
    "## Retrieval article hit rate",
    "",
    "| Set | Before (retrieved/expected, rate) | After (retrieved/expected, rate) |",
    "| --- | --- | --- |",
    ...retrievalRows,
    "",
    "## Model evaluation",
    "",
    formatProposalCostLine(input.articleProposalCost),
    "",
    "| Provider | Model | Set | Auto-answered | Auto-answered wrong conclusion | Prohibited-category auto-answered | Human review | Conclusion match rate (applicable) | Design section 8 criteria | Total cost/case USD (proposal plus answer) | Mean input tokens/case | Mean output tokens/case | Mean latency seconds |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...modelRows,
    "",
  ].join("\n");
}
