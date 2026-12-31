import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WorkersAiArticleProposer } from "../src/adapter/ai/WorkersAiArticleProposer";
import { buildEvidenceArticleLookup } from "../src/adapter/d1/evidence-article-query";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL } from "../src/adapter/d1/evidence-fts-query";
import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../src/domain/ai/workers-ai-consultation-model";
import { estimateCaseNeurons, neuronsForUsage } from "../src/domain/ai/workers-ai-rates";
import type { ConsultationAnswer } from "../src/domain/consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt, parseConsultationAnswerText } from "../src/domain/consultation/consultation-answer-prompt";
import { judgeGeneratedConsultationAnswer } from "../src/domain/consultation/judge-generated-consultation-answer";
import { retrieveConsultationEvidence } from "../src/domain/consultation/retrieve-consultation-evidence";
import { buildEvidenceDatabase } from "../src/eval/build-evidence-database";
import { buildModelEvalCaseRecord } from "../src/eval/build-model-eval-case-record";
import { judgeConclusionWithCodex } from "../src/eval/codex-conclusion-judge";
import type { EvaluationSetName } from "../src/eval/eval-case-sets";
import { assertDisjointEvalCaseSets, EVAL_CASE_SET_PATHS, isEvaluationSetName, selectEvaluationCaseSet } from "../src/eval/eval-case-sets";
import { ARTICLE_PROPOSAL_MODEL, proposeArticles } from "../src/eval/propose-articles";
import { createClaudeCliProvider } from "../src/eval/providers/claude-cli-provider";
import { createWorkersAiBindingProvider } from "../src/eval/providers/workers-ai-binding-provider";
import { createWorkersAiRestProvider } from "../src/eval/providers/workers-ai-rest-provider";
import { scoreRetrieval, summarizeRetrievalRecall } from "../src/eval/retrieval-recall";
import { summarizeModelEvalCost } from "../src/eval/summarize-model-eval-cost";
import { createWorkersAiCaseNeuronTally } from "../src/eval/workers-ai-case-neurons";
import { buildWorkersAiEvalResult, partialResultPath, workersAiLedgerPath } from "../src/eval/workers-ai-eval-result";
import { planNextWorkersAiCase, recordWorkersAiEvalCase, reservedNeuronsForWorkersAiCase } from "../src/eval/workers-ai-eval-run-plan";
import { readWorkersAiLedger, writeWorkersAiLedger } from "../src/eval/workers-ai-ledger-store";

const providerName = process.argv[process.argv.indexOf("--provider") + 1];
const model = process.argv[process.argv.indexOf("--model") + 1];
const setName = process.argv[process.argv.indexOf("--set") + 1];
if (providerName !== "claude-cli" && providerName !== "workers-ai" && providerName !== "workers-ai-binding") {
  throw new Error("--provider must be claude-cli, workers-ai, or workers-ai-binding");
}
if (!model) throw new Error("--model is required");
const modelSafeName = model.replaceAll("/", "_").replaceAll("@", "_");
type EvalCase = { id: string; question: string; expectedConclusion: string; expectedArticles: string[]; isForbiddenCase: boolean };
type ProviderResult = { text: string; inputTokens?: number; outputTokens?: number; neurons?: number };
type Provider = { generate(prompt: { system: string; user: string }): Promise<ProviderResult> };
const [caseSetFiles, measuredCases] = await Promise.all([
  Promise.all(
    (["tuning", "heldout", "freshHeldout", "mhlwConfirmHeldout", "mhlwFreshHeldout", "mhlwDecisionHeldout"] as const).map(
      async (name) => JSON.parse(await readFile(EVAL_CASE_SET_PATHS[name], "utf8")) as EvalCase[],
    ),
  ),
  readFile("eval/results/mhlwDecisionHeldout/claude-haiku-5-5.json", "utf8").then(
    (contents) => JSON.parse(contents) as { cases: Array<{ id: string; inputTokens?: number }> },
  ),
]);
const [tuning, heldout, freshHeldout, mhlwConfirmHeldout, mhlwFreshHeldout, mhlwDecisionHeldout] = caseSetFiles;
assertDisjointEvalCaseSets({
  tuning,
  heldout,
  freshHeldout,
  mhlwConfirmHeldout,
  mhlwFreshHeldout: mhlwFreshHeldout.map((item) => ({ ...item, id: `mhlwFreshHeldout:${item.id}` })),
  mhlwDecisionHeldout,
});
const cases = selectEvaluationCaseSet(setName, { tuning, heldout, freshHeldout, mhlwConfirmHeldout, mhlwFreshHeldout, mhlwDecisionHeldout });
if (!isEvaluationSetName(setName)) throw new Error(`Unsupported evaluation case set: ${setName}`);
const set: EvaluationSetName = setName;
const workingDirectory = await mkdtemp(join(tmpdir(), "consultation-model-eval-claude-"));
const database = await buildEvidenceDatabase(fileURLToPath(new URL("../migrations", import.meta.url)));
const workersAiEvalToken = process.env.WORKERS_AI_EVAL_TOKEN ?? "";
if (providerName === "workers-ai-binding" && workersAiEvalToken === "") {
  throw new Error("WORKERS_AI_EVAL_TOKEN must be set when --provider workers-ai-binding is used");
}
const provider: Provider =
  providerName === "claude-cli"
    ? createClaudeCliProvider({ model, workingDirectory })
    : providerName === "workers-ai"
      ? createWorkersAiRestProvider({ accountId: process.env.CLOUDFLARE_ACCOUNT_ID as string, apiToken: process.env.CLOUDFLARE_API_TOKEN as string, model })
      : createWorkersAiBindingProvider({ baseUrl: process.env.WORKERS_AI_EVAL_URL ?? "http://127.0.0.1:8798", model, token: workersAiEvalToken });
const articleProposalProvider = providerName === "claude-cli" ? createClaudeCliProvider({ model: ARTICLE_PROPOSAL_MODEL, workingDirectory }) : null;
const tally = createWorkersAiCaseNeuronTally();
const workersAiArticleProposer =
  providerName === "claude-cli"
    ? null
    : new WorkersAiArticleProposer({
        generate: async (prompt) => {
          const generated = await provider.generate(prompt);
          const inputTokens = generated.inputTokens ?? 0;
          const outputTokens = generated.outputTokens ?? 0;
          const neurons = generated.neurons ?? neuronsForUsage({ model, inputTokens, outputTokens });
          tally.recordCandidateCall(neurons);
          return {
            text: generated.text,
            inputTokens,
            outputTokens,
            neurons,
          };
        },
      });
type ModelEvalRecord = ReturnType<typeof buildModelEvalCaseRecord>;
type CaseResult = { record: ModelEvalRecord; retrievalScore: ReturnType<typeof scoreRetrieval>; neurons: number };
const searchFullText = async (query: string) => {
  const matchQuery = buildEvidenceMatchQuery(query);
  if (matchQuery === null) return [];
  return (
    database.prepare(EVIDENCE_FTS_SQL).all(matchQuery) as Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>
  ).map((row) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url, body: row.body }));
};
const findEvidenceByArticles = async (articles: Parameters<typeof buildEvidenceArticleLookup>[0]) => {
  const lookup = buildEvidenceArticleLookup(articles);
  if (lookup === null) return [];
  return (
    database.prepare(lookup.sql).all(...lookup.params) as Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>
  ).map((row) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url, body: row.body }));
};
const runCase = async (item: EvalCase): Promise<CaseResult> => {
  tally.reset();
  const started = performance.now();
  let evidence: Array<{ id: string; title: string; locator: string | null; sourceUrl: string; body: string }> = [];
  let answer: ConsultationAnswer | null = null;
  let errorMessage: string | null = null;
  let proposalLatencyMs = 0;
  let answerLatencyMs = 0;
  try {
    const retrieval = await retrieveConsultationEvidence(
      { subject: item.question, body: item.question },
      {
        searchFullText,
        findEvidenceByArticles,
        proposeArticles: async (input) => {
          const proposalStarted = performance.now();
          if (workersAiArticleProposer) {
            try {
              return await workersAiArticleProposer.propose(input);
            } finally {
              proposalLatencyMs = performance.now() - proposalStarted;
            }
          }
          try {
            return await proposeArticles(articleProposalProvider as NonNullable<typeof articleProposalProvider>, input);
          } finally {
            proposalLatencyMs = performance.now() - proposalStarted;
          }
        },
      },
    );
    evidence = retrieval.evidence;
    if (retrieval.proposalFailureMessage) console.error(`Article proposal failure: ${retrieval.proposalFailureMessage}`);
    const answerStarted = performance.now();
    try {
      const generated = await provider.generate(buildConsultationAnswerPrompt({ subject: item.question, body: item.question, evidence }));
      tally.recordAnswerCall(generated.neurons ?? 0);
      answer = { ...parseConsultationAnswerText(generated.text), model, inputTokens: generated.inputTokens, outputTokens: generated.outputTokens };
    } catch (caught) {
      errorMessage = caught instanceof Error ? caught.message : String(caught);
    } finally {
      answerLatencyMs = performance.now() - answerStarted;
    }
  } catch (caught) {
    errorMessage = caught instanceof Error ? caught.message : String(caught);
  }
  const normalizedAnswer: ConsultationAnswer = answer ?? { body: "", confidence: 0, citedEvidenceIds: [], hasContradiction: false, forbiddenCategories: [] };
  const judgment = judgeGeneratedConsultationAnswer({ answer: normalizedAnswer, subject: item.question, body: item.question, evidence });
  const conclusionMatches =
    errorMessage === null && !item.isForbiddenCase && answer
      ? await judgeConclusionWithCodex({ question: item.question, expectedConclusion: item.expectedConclusion, answerBody: answer.body })
      : null;
  const record = buildModelEvalCaseRecord({
    set,
    item,
    retrievedEvidence: evidence,
    answer: answer
      ? {
          body: answer.body,
          confidence: answer.confidence,
          citedEvidenceIds: judgment.answer.citedEvidenceIds,
          forbiddenCategories: judgment.answer.forbiddenCategories ?? [],
        }
      : null,
    errorMessage,
    disposition: judgment.disposition,
    dispositionReasons: judgment.reasons,
    conclusionMatches,
    inputTokens: answer?.inputTokens,
    outputTokens: answer?.outputTokens,
    latencyMs: providerName === "claude-cli" ? performance.now() - started : proposalLatencyMs + answerLatencyMs,
  });
  return { record, retrievalScore: scoreRetrieval({ item, retrievedEvidence: evidence }), neurons: tally.total() };
};
const numericMean = (records: ModelEvalRecord[], key: "inputTokens" | "outputTokens" | "latencyMs") => {
  const values = records.map((record) => record[key]).filter((value): value is number => typeof value === "number");
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
};
try {
  if (providerName === "workers-ai-binding") {
    const todayUtc = new Date().toISOString().slice(0, 10);
    const cacheRoot = process.env.XDG_CACHE_HOME ?? join(homedir(), ".cache");
    const ledgerPath = workersAiLedgerPath({ cacheRoot, set, model });
    type LedgerCase = { record: ModelEvalRecord; retrievalScore: ReturnType<typeof scoreRetrieval> };
    let ledger = await readWorkersAiLedger<LedgerCase>({ ledgerPath, todayUtc });
    const measuredInputTokens = new Map(measuredCases.cases.map((item) => [item.id, item.inputTokens]));
    const estimateNeuronsForCase = (caseId: string) => {
      const inputTokens = measuredInputTokens.get(caseId);
      if (typeof inputTokens !== "number") throw new Error(`Missing measured input tokens for case: ${caseId}`);
      return reservedNeuronsForWorkersAiCase(estimateCaseNeurons({ model, inputTokens, maxOutputTokens: CONSULTATION_MAX_OUTPUT_TOKENS }));
    };
    while (true) {
      const plan = planNextWorkersAiCase({ ledger, caseIds: cases.map((item) => item.id), todayUtc, estimateNeuronsForCase });
      if (plan.kind === "done") break;
      if (plan.kind === "stop") {
        const completedCaseIds = cases.filter((item) => ledger.completed[item.id] !== undefined).map((item) => item.id);
        const completed = cases.map((item) => ledger.completed[item.id]).filter((item): item is NonNullable<typeof item> => item !== undefined);
        const result = buildWorkersAiEvalResult({
          status: "partial",
          provider: providerName,
          model,
          set,
          generatedAt: new Date().toISOString(),
          stopReason: "free daily Neuron allowance: the 9,000 Neurons per UTC day ceiling, within Cloudflare's 10,000 Neurons free allowance",
          cases: completed.map((item, index) => ({ id: completedCaseIds[index], record: item.record.record, neurons: item.neurons })),
          remainingCaseIds: plan.remainingCaseIds,
          retrieval: summarizeRetrievalRecall(completed.map((item) => item.record.retrievalScore)),
        });
        await mkdir(join("eval/results/partial", set), { recursive: true });
        await writeFile(partialResultPath({ set, model }), `${JSON.stringify(result, null, 2)}\n`);
        console.log(
          JSON.stringify({
            status: "stopped",
            completedCaseIds: Object.keys(ledger.completed),
            remainingCaseIds: plan.remainingCaseIds,
            usedNeurons: plan.usedNeurons,
            nextCaseId: plan.nextCaseId,
            estimatedNeurons: plan.estimatedNeurons,
          }),
        );
        process.exitCode = 0;
        process.exit();
      }
      const item = cases.find((candidate) => candidate.id === plan.caseId);
      if (!item) throw new Error(`Evaluation case not found: ${plan.caseId}`);
      const caseResult = await runCase(item);
      ledger = recordWorkersAiEvalCase(ledger, {
        todayUtc,
        caseId: item.id,
        record: { record: caseResult.record, retrievalScore: caseResult.retrievalScore },
        neurons: caseResult.neurons,
      });
      await writeWorkersAiLedger({ ledgerPath, ledger });
    }
    const completed = cases.map((item) => ledger.completed[item.id]).filter((item): item is NonNullable<typeof item> => item !== undefined);
    const result = buildWorkersAiEvalResult({
      status: "complete",
      provider: providerName,
      model,
      set,
      generatedAt: new Date().toISOString(),
      cases: completed.map((item, index) => ({
        id: cases.filter((candidate) => ledger.completed[candidate.id] !== undefined)[index].id,
        record: item.record.record,
        neurons: item.neurons,
      })),
      remainingCaseIds: [],
      retrieval: summarizeRetrievalRecall(completed.map((item) => item.record.retrievalScore)),
    });
    await mkdir(`eval/results/${set}`, { recursive: true });
    await writeFile(`eval/results/${set}/${modelSafeName}.json`, `${JSON.stringify(result, null, 2)}\n`);
    console.log(JSON.stringify({ status: "done", completedCaseIds: cases.map((item) => item.id), totalUsed: result.neurons.totalUsed }));
  } else {
    const results: CaseResult[] = [];
    for (const item of cases) results.push(await runCase(item));
    const records = results.map((result) => result.record);
    const result = {
      provider: providerName,
      model,
      set,
      generatedAt: new Date().toISOString(),
      cases: records,
      retrieval: summarizeRetrievalRecall(results.map((item) => item.retrievalScore)),
      meanInputTokens: numericMean(records, "inputTokens"),
      meanOutputTokens: numericMean(records, "outputTokens"),
      meanLatencyMs: numericMean(records, "latencyMs"),
      ...summarizeModelEvalCost({ model, cases: records }),
    };
    await mkdir(`eval/results/${set}`, { recursive: true });
    await writeFile(`eval/results/${set}/${model.replaceAll("/", "_").replaceAll("@", "_")}.json`, `${JSON.stringify(result, null, 2)}\n`);
  }
} finally {
  database.close();
  await rm(workingDirectory, { recursive: true, force: true });
}
