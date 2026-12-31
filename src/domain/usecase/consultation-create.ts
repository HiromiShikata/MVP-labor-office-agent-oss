import { convertTokensToNeurons, WORKERS_AI_FREE_DAILY_NEURONS } from "../ai/ai-daily-budget";
import { judgeModelEvaluationGate, type ModelEvaluationRecord } from "../ai/model-evaluation-record";
import { promptInputTokenBound, reservedNeuronsForPrompt } from "../ai/workers-ai-call-reservation";
import { CONSULTATION_MAX_INPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../ai/workers-ai-consultation-model";
import { CURRENT_NOTICE_VERSION } from "../consent/notice-version";
import type { ArticleProposal } from "../consultation/article-proposal";
import { buildArticleProposalPrompt } from "../consultation/article-proposal";
import { citeAnswerEvidence } from "../consultation/cite-answer-evidence";
import type { ConsultationAnswer, ConsultationAnswerGenerator } from "../consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt } from "../consultation/consultation-answer-prompt";
import { consultationEvidenceQuery } from "../consultation/consultation-evidence-query";
import { normalizeConsultationTopic } from "../consultation/consultation-topic";
import { judgeGeneratedConsultationAnswer } from "../consultation/judge-generated-consultation-answer";
import { retrieveConsultationEvidence } from "../consultation/retrieve-consultation-evidence";
import { UNWRITTEN_ANSWER_BODY } from "../consultation/unwritten-answer-body";
import type { ConsentRepository } from "./adapter-interface/repository/consent-repository";
import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
import type { ConsultationEvidenceRepository } from "./adapter-interface/repository/evidence-repository";
import type { UsageBudgetRepository } from "./adapter-interface/repository/usage-budget-repository";

export type ConsultationCreateResult =
  | {
      outcome: "created";
      consultationId: string;
      disposition: string;
      reasons: string[];
      dailyUsageAbove99Percent: boolean;
      answer: { body: string; confidence: number; evidenceIds: string[] };
      citations: Array<{ evidenceId: string; title: string; locator: string | null; sourceUrl: string; lawDisplayName: string; articleNumber: string }>;
      evidenceIds: string[];
    }
  | { outcome: "consent_required" }
  | { outcome: "input_too_long" };

export type ConsultationCreatePorts = {
  repository: ConsultationRepository;
  evidence: ConsultationEvidenceRepository;
  budget: UsageBudgetRepository;
  consent: ConsentRepository;
  generator: ConsultationAnswerGenerator;
  createId: () => string;
  timestamp: () => string;
  noticeVersion?: string;
  modelEvaluationRecord?: ModelEvaluationRecord;
  articleProposer?: { propose(input: { subject: string; body: string }): Promise<ArticleProposal> };
};

function tokenCountsOf(value: unknown): { inputTokens: number; outputTokens: number } | null {
  if (typeof value !== "object" || value === null) return null;
  if (!("inputTokens" in value) || !("outputTokens" in value)) return null;
  return typeof value.inputTokens === "number" && typeof value.outputTokens === "number"
    ? { inputTokens: value.inputTokens, outputTokens: value.outputTokens }
    : null;
}

function modelResponded(value: unknown): boolean {
  return typeof value === "object" && value !== null && "modelResponded" in value && value.modelResponded === true;
}

export async function consultationCreate(
  input: { clientId: string; subject: string; body: string },
  ports: ConsultationCreatePorts,
): Promise<ConsultationCreateResult> {
  const consent = await ports.consent.findLatest(input.clientId);
  if (!consent || consent.noticeVersion !== CURRENT_NOTICE_VERSION) return { outcome: "consent_required" };
  if (promptInputTokenBound(buildConsultationAnswerPrompt({ subject: input.subject, body: input.body, evidence: [] })) > CONSULTATION_MAX_INPUT_TOKENS) {
    return { outcome: "input_too_long" };
  }
  const consultationId = ports.createId();
  const timestamp = ports.timestamp();
  const day = timestamp.slice(0, 10);
  const usageNeurons = (usage: { inputTokens: number; outputTokens: number }) =>
    convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens });
  const reserveCall = (reservedNeurons: number) => ports.budget.reserveNeurons(day, reservedNeurons, WORKERS_AI_FREE_DAILY_NEURONS);
  const settleCall = async (reservedNeurons: number, actualNeurons: number) => {
    if (actualNeurons !== reservedNeurons) await ports.budget.recordUsedNeurons(day, actualNeurons - reservedNeurons);
  };
  const failedCallNeurons = (error: unknown, reservedNeurons: number) => {
    const counts = tokenCountsOf(error);
    if (counts) return usageNeurons(counts);
    return modelResponded(error) ? reservedNeurons : 0;
  };
  const reasons: string[] = [];
  let dailyUsageAbove99Percent = false;
  const stopForBudget = async () => {
    reasons.push("ai_budget_exhausted");
    dailyUsageAbove99Percent = (await ports.budget.findUsedNeurons(day)) > WORKERS_AI_FREE_DAILY_NEURONS * 0.99;
  };
  let evidence: Awaited<ReturnType<ConsultationCreatePorts["evidence"]["search"]>>;
  const fullTextSearch = () => ports.evidence.search(consultationEvidenceQuery({ subject: input.subject, body: input.body }));
  try {
    if (!ports.articleProposer) {
      evidence = await fullTextSearch();
    } else {
      const articleReserved = reservedNeuronsForPrompt(buildArticleProposalPrompt({ subject: input.subject, body: input.body }));
      if (!(await reserveCall(articleReserved))) {
        await stopForBudget();
        evidence = await fullTextSearch();
      } else {
        const articleProposer = ports.articleProposer;
        const retrieval = await retrieveConsultationEvidence(
          { subject: input.subject, body: input.body },
          {
            searchFullText: ports.evidence.search.bind(ports.evidence),
            findEvidenceByArticles: ports.evidence.findEvidenceByArticles?.bind(ports.evidence) ?? (async () => []),
            proposeArticles: async (proposalInput) => {
              let proposal: ArticleProposal;
              try {
                proposal = await articleProposer.propose(proposalInput);
              } catch (error) {
                await settleCall(articleReserved, failedCallNeurons(error, articleReserved));
                throw error;
              }
              const counts = tokenCountsOf(proposal);
              await settleCall(articleReserved, counts ? usageNeurons(counts) : articleReserved);
              return proposal;
            },
          },
        );
        evidence = retrieval.evidence;
        if (retrieval.proposalFailureMessage) console.error(`Article proposal failure: ${retrieval.proposalFailureMessage}`);
      }
    }
  } catch (error) {
    console.error("Evidence search failure", error);
    await ports.repository.create({
      id: consultationId,
      clientId: input.clientId,
      subject: input.subject,
      status: "needs_review",
      createdAt: timestamp,
      updatedAt: timestamp,
      disposition: "needs_review",
      reasons: ["evidence_search_failed"],
      topic: "その他",
    });
    await ports.repository.createMessage({ id: ports.createId(), consultationId, body: input.body, createdAt: timestamp });
    await ports.repository.createAnswer({
      id: ports.createId(),
      consultationId,
      body: UNWRITTEN_ANSWER_BODY,
      confidence: 0,
      disposition: "needs_review",
      reasons: ["evidence_search_failed"],
      createdAt: timestamp,
    });
    await ports.repository.createAgentRun({
      id: ports.createId(),
      consultationId,
      evidenceIds: [],
      confidence: 0,
      decision: "needs_review",
      model: ports.generator.model ?? WORKERS_AI_CONSULTATION_MODEL,
      createdAt: timestamp,
    });
    return {
      outcome: "created",
      consultationId,
      disposition: "needs_review",
      reasons: ["evidence_search_failed"],
      dailyUsageAbove99Percent: false,
      answer: { body: UNWRITTEN_ANSWER_BODY, confidence: 0, evidenceIds: [] },
      evidenceIds: [],
      citations: [],
    };
  }
  let answer: ConsultationAnswer = {
    body: UNWRITTEN_ANSWER_BODY,
    confidence: 0,
    citedEvidenceIds: [],
    hasContradiction: false,
    forbiddenCategories: [],
  };
  let generationAttempted = false;
  const answerPrompt = buildConsultationAnswerPrompt({ subject: input.subject, body: input.body, evidence });
  const answerReserved = reservedNeuronsForPrompt(answerPrompt);
  if (!(await reserveCall(answerReserved))) {
    await stopForBudget();
  } else {
    generationAttempted = true;
    let generated: ConsultationAnswer | null = null;
    try {
      generated = await ports.generator.generate({ subject: input.subject, body: input.body, evidence });
    } catch (error) {
      if (error instanceof Error && error.message === "D1 write failure") throw error;
      await settleCall(answerReserved, failedCallNeurons(error, answerReserved));
      console.error("AI generation failure", error);
      reasons.push("invalid_model_output");
    }
    if (generated) {
      answer = generated;
      const counts = tokenCountsOf(generated);
      if (counts) {
        await settleCall(answerReserved, usageNeurons(counts));
      } else {
        await settleCall(answerReserved, answerReserved);
        reasons.push("invalid_model_output");
      }
    }
  }
  let judgedDisposition = "needs_review";
  if (generationAttempted) {
    const judgment = judgeGeneratedConsultationAnswer({ answer, subject: input.subject, body: input.body, evidence });
    answer = judgment.answer;
    judgedDisposition = judgment.disposition;
    reasons.push(...judgment.reasons);
    const gate = judgeModelEvaluationGate({ model: answer.model ?? ports.generator.model ?? null, record: ports.modelEvaluationRecord ?? {} });
    if (gate.reason) reasons.push(gate.reason);
  }
  const citedAnswer = citeAnswerEvidence({
    body: answer.body,
    citedEvidenceIds: answer.citedEvidenceIds,
    evidenceIds: evidence.map((item) => item.id),
  });
  const uniqueReasons = [...new Set(reasons)];
  const disposition = uniqueReasons.length ? "needs_review" : judgedDisposition;
  await ports.repository.create({
    id: consultationId,
    clientId: input.clientId,
    subject: input.subject,
    status: disposition,
    createdAt: timestamp,
    updatedAt: timestamp,
    disposition,
    reasons: uniqueReasons,
    topic: normalizeConsultationTopic(answer.topic),
  });
  await ports.repository.createMessage({ id: ports.createId(), consultationId, body: input.body, createdAt: timestamp });
  await ports.repository.createAnswer({
    id: ports.createId(),
    consultationId,
    body: citedAnswer.body,
    confidence: answer.confidence,
    disposition,
    reasons: uniqueReasons,
    createdAt: timestamp,
  });
  await ports.repository.createAgentRun({
    id: ports.createId(),
    consultationId,
    evidenceIds: citedAnswer.citedEvidenceIds,
    confidence: answer.confidence,
    decision: disposition,
    model: answer.model ?? WORKERS_AI_CONSULTATION_MODEL,
    createdAt: timestamp,
  });
  return {
    outcome: "created",
    consultationId,
    disposition,
    reasons: uniqueReasons,
    dailyUsageAbove99Percent,
    answer: { body: citedAnswer.body, confidence: answer.confidence, evidenceIds: citedAnswer.citedEvidenceIds },
    evidenceIds: evidence.map((item) => item.id),
    citations: citedAnswer.citedEvidenceIds
      .map((evidenceId) => evidence.find((item) => item.id === evidenceId))
      .filter((item) => item !== undefined)
      .map((item) => ({
        evidenceId: item.id,
        title: item.title,
        locator: item.locator,
        sourceUrl: item.sourceUrl,
        lawDisplayName: item.title,
        articleNumber: item.locator ?? "",
      })),
  };
}
