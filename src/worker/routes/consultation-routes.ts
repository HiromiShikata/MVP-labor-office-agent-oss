import { WorkersAiArticleProposer, WorkersAiBindingArticleGenerator } from "../../adapter/ai/WorkersAiArticleProposer";
import { WorkersAiConsultationAnswerGenerator } from "../../adapter/ai/WorkersAiConsultationAnswerGenerator";
import { MODEL_EVALUATION_RECORD } from "../../domain/ai/model-evaluation-record";
import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import type { ClientRecord } from "../../domain/usecase/adapter-interface/repository/client-repository";
import { consultationAnswerEdit } from "../../domain/usecase/consultation-answer-edit";
import { consultationApprove } from "../../domain/usecase/consultation-approve";
import { type ConsultationCreatePorts, consultationCreate } from "../../domain/usecase/consultation-create";
import { consultationFind } from "../../domain/usecase/consultation-find";
import { consultationList } from "../../domain/usecase/consultation-list";
import { consultationReviewRequest } from "../../domain/usecase/consultation-review-request";
import {
  clientRepository,
  consentRepository,
  consultationRepository,
  type Env,
  effectiveClientId,
  evidenceRepository,
  id,
  isOffice,
  jsonError,
  notice,
  now,
  ownClientIdOf,
  parsePagination,
  permitted,
  principal,
  readJson,
  tenantPermitted,
  viewableClientIds,
  type WorkerApp,
} from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

const generator = (env: Env) => new WorkersAiConsultationAnswerGenerator(env.AI);
const articleProposer = (env: Env) => new WorkersAiArticleProposer(new WorkersAiBindingArticleGenerator(env.AI));
type ConsultationListItem = Awaited<ReturnType<typeof consultationList>>["consultations"][number] & {
  confidence?: number;
  evidenceCount?: number;
};
const mapConsultation = (item: ConsultationListItem) => ({
  id: item.id,
  clientId: item.clientId,
  subject: item.subject,
  status: item.status,
  createdAt: item.createdAt,
  updatedAt: item.updatedAt,
  ...(item.question ? { question: item.question } : {}),
  ...(item.clientName ? { clientName: item.clientName } : {}),
  ...(item.reasons ? { reasons: item.reasons } : {}),
  ...(item.topic ? { topic: item.topic } : {}),
  ...(item.confidence !== undefined ? { confidence: item.confidence } : {}),
  ...(item.evidenceCount !== undefined ? { evidenceCount: item.evidenceCount } : {}),
});

const enrichConsultations = async (
  env: Env,
  repository: ReturnType<typeof consultationRepository>,
  scoped: Awaited<ReturnType<typeof consultationList>>["consultations"],
) => {
  const clientsRepository = clientRepository(env);
  const uniqueClientIds = [...new Set(scoped.map((item) => item.clientId))];
  const clientRecords = await Promise.all(uniqueClientIds.map((clientId) => clientsRepository.find(clientId)));
  const clientNames = new Map(clientRecords.filter((client): client is ClientRecord => client !== null).map((client) => [client.id, client.name]));
  const agentRunRows = (
    await env.DB.prepare("SELECT id,consultation_id,evidence_ids_json,task FROM agent_runs WHERE task<>? ORDER BY created_at DESC,id DESC")
      .bind("human_edit")
      .all<{
        id: string;
        consultation_id: string;
        evidence_ids_json: string;
        task: string;
      }>()
  ).results;
  const latestAgentRuns = new Map<string, (typeof agentRunRows)[number]>();
  for (const run of agentRunRows) {
    if (run.task !== "human_edit" && !latestAgentRuns.has(run.consultation_id)) latestAgentRuns.set(run.consultation_id, run);
  }
  return Promise.all(
    scoped.map(async (item) => {
      const [answer, consultationEvidenceIds] = await Promise.all([repository.findAnswer(item.id), repository.findAgentEvidenceIds(item.id)]);
      const latestAgentRun = latestAgentRuns.get(item.id);
      const evidenceIds =
        consultationEvidenceIds.length || !latestAgentRun ? consultationEvidenceIds : (JSON.parse(latestAgentRun.evidence_ids_json) as string[]);
      return {
        ...item,
        clientName: clientNames.get(item.clientId),
        ...(answer ? { confidence: answer.confidence } : {}),
        ...(answer || latestAgentRun ? { evidenceCount: evidenceIds.length } : {}),
      };
    }),
  );
};

export const registerConsultationRoutes = (app: WorkerApp) => {
  app.post("/api/consultations", async (c) => {
    const input = await readJson<{ clientId: string; subject: string; body: string }>(c.req.raw);
    if (
      !input ||
      typeof input.clientId !== "string" ||
      typeof input.subject !== "string" ||
      !input.subject.trim() ||
      typeof input.body !== "string" ||
      !input.body.trim()
    )
      return jsonError("invalid_request", 400);
    if (!(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
    const repository = consultationRepository(c.env);
    const result = await consultationCreate(input, {
      repository,
      evidence: evidenceRepository(c.env),
      budget: repository as ConsultationCreatePorts["budget"],
      consent: consentRepository(c.env),
      generator: generator(c.env) as ConsultationCreatePorts["generator"],
      articleProposer: articleProposer(c.env),
      createId: id,
      timestamp: now,
      modelEvaluationRecord: MODEL_EVALUATION_RECORD,
    });
    if (result.outcome === "consent_required") return jsonError("consent_required", 403);
    if (result.outcome === "input_too_long") return jsonError("input_too_long", 400);
    if (result.reasons.includes("ai_budget_exhausted") && result.dailyUsageAbove99Percent)
      return c.json({ consultationId: result.consultationId, evidenceIds: result.evidenceIds, disposition: result.disposition, reasons: result.reasons }, 429);
    const citations = result.citations;
    return c.json({
      consultationId: result.consultationId,
      ...(result.disposition === "auto_answered"
        ? {
            answer: {
              ...(c.get("clientCompanyScope")?.kind === "client" ? {} : { body: result.answer.body }),
              confidence: result.answer.confidence,
              citations,
            },
          }
        : {}),
      evidenceIds: result.evidenceIds,
      disposition: result.disposition,
      reasons: result.reasons,
      label: result.disposition === "auto_answered" ? "AI による回答" : undefined,
    });
  });
  app.get("/api/consultations", async (c) => {
    const authenticatedPrincipal = principal(c.req.raw, c.env);
    const requestedClientId = effectiveClientId(c.req.raw, c.env);
    if (isTenantAuthEnabled(c.env) && !requestedClientId) {
      const pagination = parsePagination(c.req.raw);
      if (!pagination) return jsonError("invalid_pagination", 400);
      const repository = consultationRepository(c.env);
      const query = c.req.query("q");
      const counted = (
        await Promise.all((await viewableClientIds(c)).map((clientId) => consultationList({ clientId, status: null, query }, { repository })))
      ).flatMap((result) => result.consultations);
      const statusCounts = { needs_review: 0, auto_answered: 0, replied: 0 };
      for (const item of counted) if (item.status in statusCounts) statusCounts[item.status as keyof typeof statusCounts] += 1;
      const status = c.req.query("status") ?? null;
      const matching = counted
        .filter((item) => status === null || item.status === status)
        .sort((first, second) => second.createdAt.localeCompare(first.createdAt));
      const page = matching.slice(pagination.offset, pagination.offset + pagination.limit);
      const enriched = await enrichConsultations(c.env, repository, page);
      return c.json({
        consultations: enriched.map(mapConsultation),
        total: matching.length,
        ...(Object.values(statusCounts).some((count) => count > 0) ? { statusCounts } : {}),
      });
    }
    const explicitClientId = c.req.query("clientId") ?? c.req.header("X-Client-Id");
    if (authenticatedPrincipal?.role === "client" && explicitClientId && explicitClientId !== authenticatedPrincipal.clientId)
      return jsonError("forbidden", 403);
    const clientId = requestedClientId;
    if (!clientId && authenticatedPrincipal?.role !== "office") return jsonError("client_id_required", 400);
    if (clientId && (isTenantAuthEnabled(c.env) ? !(await tenantPermitted(c, clientId)) : !permitted(c.req.raw, c.env, clientId)))
      return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const repository = consultationRepository(c.env);
    const result = await consultationList({ clientId, status: c.req.query("status") ?? null, query: c.req.query("q"), ...pagination }, { repository });
    const countResult = await consultationList({ clientId, status: null, query: c.req.query("q") }, { repository });
    const scopedConsultations =
      authenticatedPrincipal?.role === "client"
        ? result.consultations.filter((item) => item.clientId === authenticatedPrincipal.clientId)
        : result.consultations;
    const scopedCountConsultations =
      authenticatedPrincipal?.role === "client"
        ? countResult.consultations.filter((item) => item.clientId === authenticatedPrincipal.clientId)
        : countResult.consultations;
    const statusCounts = { needs_review: 0, auto_answered: 0, replied: 0 };
    for (const item of scopedCountConsultations) {
      if (item.status in statusCounts) statusCounts[item.status as keyof typeof statusCounts] += 1;
    }
    const enrichedConsultations = await enrichConsultations(c.env, repository, scopedConsultations);
    return c.json({
      consultations: enrichedConsultations.map(mapConsultation),
      total: authenticatedPrincipal?.role === "client" ? scopedConsultations.length : result.total,
      ...(Object.values(statusCounts).some((count) => count > 0) ? { statusCounts } : {}),
    });
  });
  app.get("/api/consultations/:id", async (c) => {
    const requestedClientId = c.req.query("clientId") || c.req.header("X-Client-Id") || null;
    const authenticatedPrincipal = principal(c.req.raw, c.env);
    if (authenticatedPrincipal?.role === "client" && requestedClientId && requestedClientId !== authenticatedPrincipal.clientId)
      return jsonError("forbidden", 403);
    const result = await consultationFind({ id: c.req.param("id") }, { repository: consultationRepository(c.env) });
    if (result.outcome === "not_found" || !result.consultation) return jsonError("not found", 404);
    const consultation = result.consultation;
    const clientId =
      requestedClientId ??
      authenticatedPrincipal?.clientId ??
      ownClientIdOf(c) ??
      (isTenantAuthEnabled(c.env) || (authenticatedPrincipal?.role === "office" && result.answer) ? consultation.clientId : null);
    if (!clientId) return jsonError("client_id_required", 400);
    if (!(await tenantPermitted(c, clientId)) || result.consultation.clientId !== clientId) return jsonError("forbidden", 403);
    const citations = result.citations;
    const clientName = (await clientRepository(c.env).find(consultation.clientId))?.name;
    const approved = consultation.status === "replied" || (result.answer?.approvedBy !== null && result.answer?.approvedBy !== undefined);
    const isClientRequester = c.get("clientCompanyScope")?.kind === "client" || authenticatedPrincipal?.role === "client";
    const answerHumanWritten = result.answer?.disposition === "human_edit";
    return c.json({
      consultation: {
        id: consultation.id,
        clientId: consultation.clientId,
        ...(clientName ? { clientName } : {}),
        subject: consultation.subject,
        ...(consultation.question ? { question: consultation.question } : {}),
        ...(consultation.topic ? { topic: consultation.topic } : {}),
        status: consultation.status,
        createdAt: consultation.createdAt,
        updatedAt: consultation.updatedAt,
        disposition: consultation.disposition ?? result.answer?.disposition,
        ...(isWebScreensEnabled(c.env) && isOffice(c) ? { answerHumanWritten } : {}),
        reasons: consultation.reasons ?? [],
        ...(c.get("clientCompanyScope")?.kind === "client"
          ? result.answer?.approvedBy
            ? { answer: { body: result.answer.body, citations: result.citations.map(({ body: _body, ...citation }) => citation) } }
            : {}
          : authenticatedPrincipal?.role === "client"
            ? result.answer && (approved || result.answer.disposition === "auto_answered")
              ? { answer: { body: result.answer.body, citations: result.citations.map(({ body: _body, ...citation }) => citation) } }
              : {}
            : result.answer && isOffice(c) && !approved
              ? { answer: { body: result.answer.body, confidence: result.answer.confidence, citations } }
              : approved
                ? { answer: result.answer ? { body: result.answer.body, citations } : undefined }
                : {}),
        ...(isClientRequester ? {} : { approvedBy: result.answer?.approvedBy ?? null }),
        ...(result.answer?.disposition === "auto_answered" ? { label: "AI による回答" } : {}),
      },
    });
  });
  app.put("/api/consultations/:id/answer", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const input = await readJson<{ body: string }>(c.req.raw);
    if (!input || typeof input.body !== "string") return jsonError("invalid_body", 400);
    const repository = consultationRepository(c.env);
    if (isTenantAuthEnabled(c.env)) {
      const consultation = await repository.find(c.req.param("id"));
      if (!consultation || !(await tenantPermitted(c, consultation.clientId))) return jsonError("forbidden", 403);
    }
    if (!(await repository.findAnswer(c.req.param("id")))) return jsonError("not_found", 404);
    const result = await consultationAnswerEdit(
      { consultationId: c.req.param("id"), body: input.body, createdAt: now(), markHumanEdit: isWebScreensEnabled(c.env) },
      { repository, createId: id },
    );
    if (result.outcome === "invalid_body") return jsonError("invalid_body", 400);
    if (result.outcome === "not_found") return jsonError("not_found", 404);
    if (result.outcome === "already_replied") return jsonError("already_replied", 409);
    if (result.outcome !== "updated") return jsonError("invalid_body", 400);
    return c.json({ answer: { body: result.body } });
  });
  app.post("/api/consultations/:id/approve", async (c) => {
    const scope = effectiveClientId(c.req.raw, c.env);
    if (!isOffice(c)) return jsonError("forbidden", 403);
    if (!scope) return jsonError("client_id_required", 400);
    if (!(await tenantPermitted(c, scope))) return jsonError("forbidden", 403);
    const consultation = await consultationRepository(c.env).find(c.req.param("id"));
    if (!consultation) return jsonError("not found", 404);
    if (consultation.clientId !== scope) return jsonError("forbidden", 403);
    const repository = consultationRepository(c.env);
    const result = await consultationApprove(
      {
        consultationId: c.req.param("id"),
        clientId: scope,
        timestamp: now(),
        approvedBy: c.get("user")?.id ?? "office",
        requireWrittenAnswer: isWebScreensEnabled(c.env),
      },
      { repository },
    );
    if (result.outcome === "not_found") return jsonError("not found", 404);
    if (result.outcome === "forbidden") return jsonError("forbidden", 403);
    if (result.outcome === "answer_not_written") return jsonError("answer_not_written", 409);
    return c.json({ consultationId: result.consultationId, status: "replied" });
  });
  app.post("/api/consultations/:id/review-request", async (c) => {
    const clientCompanyScope = c.get("clientCompanyScope");
    const clientId = clientCompanyScope?.kind === "client" ? ownClientIdOf(c) : effectiveClientId(c.req.raw, c.env);
    if (!clientId || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    const consultation = await consultationRepository(c.env).find(c.req.param("id"));
    if (!consultation) return jsonError("not found", 404);
    if (consultation.clientId !== clientId) return jsonError("forbidden", 403);
    const result = await consultationReviewRequest(
      { consultationId: c.req.param("id"), clientId, timestamp: now() },
      {
        repository: consultationRepository(c.env),
        consent: consentRepository(c.env),
        noticeVersion: notice.noticeVersion,
      },
    );
    if (result.outcome === "not_found") return jsonError("not found", 404);
    if (result.outcome === "forbidden") return jsonError("forbidden", 403);
    if (result.outcome === "consent_required") return jsonError("consent_required", 403);
    return c.json({ id: result.consultationId, status: "review_requested" });
  });
};
