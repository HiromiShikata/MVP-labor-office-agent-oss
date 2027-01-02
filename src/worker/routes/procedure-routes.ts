import { isProcedureInformationAnswer, procedureDeadlineRule } from "../../domain/procedure/procedure-information";
import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import type { ProcedureRecord } from "../../domain/usecase/adapter-interface/repository/procedure-repository";
import { procedureAnswer } from "../../domain/usecase/procedure-answer";
import { procedureBulkApprove } from "../../domain/usecase/procedure-bulk-approve";
import { procedureCreateFromEmployeeEvent } from "../../domain/usecase/procedure-create-from-employee-event";
import { procedureDetailDescribe } from "../../domain/usecase/procedure-detail-describe";
import { procedureDraftEdit } from "../../domain/usecase/procedure-draft-edit";
import { procedureInformationFind } from "../../domain/usecase/procedure-information-find";
import { procedureList } from "../../domain/usecase/procedure-list";
import {
  clientRepository,
  consentRepository,
  effectiveClientId,
  evidenceRepository,
  id,
  isOffice,
  jsonError,
  now,
  ownClientIdOf,
  parsePagination,
  permitted,
  principal,
  procedureRepository,
  readJson,
  tenantPermitted,
  viewableClientIds,
  type WorkerApp,
} from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

const mapProcedure = (item: ProcedureRecord | null) =>
  item && {
    id: item.id,
    clientId: item.clientId,
    employeeId: item.employeeId,
    kind: item.kind,
    status: item.status,
    eventDate: item.eventDate,
    createdAt: item.createdAt,
    ...(item.employeeName ? { employeeName: item.employeeName } : {}),
    ...(item.clientName ? { clientName: item.clientName } : {}),
    dueOn: item.dueOn ?? null,
  };

const compareByDeadline = (first: ProcedureRecord, second: ProcedureRecord) =>
  (first.dueOn ?? "9999-12-31").localeCompare(second.dueOn ?? "9999-12-31") || first.createdAt.localeCompare(second.createdAt);

export const registerProcedureRoutes = (app: WorkerApp) => {
  app.post("/api/employee-events", async (c) => {
    const input = await readJson<{
      clientId: string;
      kind: "join" | "leave";
      leaveDate?: string;
      employeeId?: string;
      procedureCaseId?: string;
      employee: Record<string, unknown>;
    }>(c.req.raw);
    if (
      !input ||
      typeof input.clientId !== "string" ||
      (input.kind !== "join" && input.kind !== "leave") ||
      !input.employee ||
      typeof input.employee !== "object" ||
      Object.keys(input.employee).length === 0 ||
      (input.employeeId !== undefined && typeof input.employeeId !== "string") ||
      (input.procedureCaseId !== undefined && (typeof input.procedureCaseId !== "string" || !input.procedureCaseId))
    )
      return jsonError("invalid_request", 400);
    if (input.kind === "leave" && (!input.leaveDate || !/^\d{4}-\d{2}-\d{2}$/.test(input.leaveDate) || typeof input.employee.applicableInsurance !== "string"))
      return jsonError("invalid_request", 400);
    if (!(await tenantPermitted(c, input.clientId))) return jsonError("forbidden", 403);
    const result = await procedureCreateFromEmployeeEvent(input, {
      repository: procedureRepository(c.env),
      consent: consentRepository(c.env),
      createId: id,
      timestamp: now,
      requesterRole: principal(c.req.raw, c.env)?.role === "client" ? "client" : "office",
    });
    if (result.outcome === "invalid_procedure_case") {
      if (isWebScreensEnabled(c.env) && c.get("clientCompanyScope")?.kind === "client") return jsonError("not_found", 404);
      return jsonError("invalid_procedure_case", 400);
    }
    if (result.outcome === "consent_required") return jsonError("consent_required", 403);
    if (result.outcome === "collecting_info")
      return c.json({ procedureCaseId: result.procedureCaseId, status: "collecting_info", missingFields: result.missingFields, questions: result.questions });
    if (result.outcome === "created")
      return c.json({
        procedureCaseId: result.procedureCaseId,
        status: "drafted",
        deadlineOn: result.deadlineOn,
        premiumBreakdown: result.premiumBreakdown,
        draftId: result.draftId,
        missingFields: result.missingFields,
      });
    if (result.outcome === "invalid_leave_date") return jsonError("invalid_leave_date", 400);
    if (result.outcome === "missing_required_fields") return c.json({ error: "missing_required_fields", missingFields: result.missingFields }, 400);
    if (result.outcome === "employee_not_found") return jsonError("employee_not_found", 404);
    if (result.outcome === "employee_already_left") return jsonError("employee_already_left", 409);
    if (result.outcome === "invalid_hired_on") return jsonError("invalid_hired_on", 400);
    if (result.outcome === "unsupported_monthly_remuneration") return jsonError("unsupported_monthly_remuneration", 400);
    if (result.outcome === "unsupported_prefecture") return c.json({ error: "unsupported_prefecture", prefecture: result.prefecture }, 400);
    return c.json(result);
  });
  app.get("/api/procedures", async (c) => {
    const authenticatedPrincipal = principal(c.req.raw, c.env);
    const clientId = effectiveClientId(c.req.raw, c.env);
    if (isTenantAuthEnabled(c.env) && !clientId) {
      const procedures = (
        await Promise.all(
          (
            await viewableClientIds(c)
          ).map((id) => procedureRepository(c.env).list(id, c.req.query("status") ?? null, c.req.query("kind") ?? null, c.req.query("dueWithin") ?? null)),
        )
      )
        .flat()
        .sort(compareByDeadline);
      return c.json({ procedures: procedures.map(mapProcedure) });
    }
    if (!clientId && authenticatedPrincipal?.role !== "office") return jsonError("client_id_required", 400);
    if (clientId && (isTenantAuthEnabled(c.env) ? !(await tenantPermitted(c, clientId)) : !permitted(c.req.raw, c.env, clientId)))
      return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const result = await procedureList(
      {
        clientId: clientId ?? "",
        status: c.req.query("status") ?? null,
        kind: c.req.query("kind") ?? null,
        dueWithin: c.req.query("dueWithin") ?? null,
        query: c.req.query("q") ?? "",
        ...pagination,
      },
      { repository: procedureRepository(c.env) },
    );
    return c.json({ procedures: result.procedures.map(mapProcedure), total: result.total });
  });
  app.get("/api/procedures/:id", async (c) => {
    const clientId =
      c.req.query("clientId") ??
      c.req.header("X-Client-Id") ??
      (principal(c.req.raw, c.env)?.role === "client" ? principal(c.req.raw, c.env)?.clientId : null) ??
      ownClientIdOf(c);
    if (!clientId) return jsonError("client_id_required", 400);
    const repository = procedureRepository(c.env);
    const row = await repository.find(c.req.param("id"));
    if (!row) return jsonError("not found", 404);
    if (row.clientId !== clientId || !(await tenantPermitted(c, row.clientId))) return jsonError("forbidden", 403);
    const deadline = await repository.findDeadline(c.req.param("id"));
    const isClient = principal(c.req.raw, c.env)?.role === "client" || c.get("clientCompanyScope")?.kind === "client";
    const draft = isClient ? null : await repository.findDraft(c.req.param("id"));
    const detail = isClient ? null : await procedureDetailDescribe({ procedure: row, draft }, { repository, evidence: evidenceRepository(c.env) });
    const information = await procedureInformationFind(row, { repository });
    const clientName = (await clientRepository(c.env).find(row.clientId))?.name;
    return c.json({
      procedureCase: {
        ...mapProcedure(row),
        ...(clientName ? { clientName } : {}),
        ...(information.employeeName ? { employeeName: information.employeeName } : {}),
      },
      deadline,
      draft,
      ...(detail ? { detail } : {}),
      deadlineRule: procedureDeadlineRule(row.kind),
      information: information.items,
    });
  });
  app.post("/api/procedures/:id/answer", async (c) => {
    const authenticatedPrincipal = principal(c.req.raw, c.env);
    if (!isTenantAuthEnabled(c.env) && !authenticatedPrincipal) return jsonError("forbidden", 403);
    const existing = await procedureRepository(c.env).find(c.req.param("id"));
    if (!existing) return jsonError("procedure_not_found", 404);
    if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, existing.clientId))) return jsonError("forbidden", 403);
    const input = await readJson<{ answers: Record<string, string> }>(c.req.raw);
    if (!input?.answers || typeof input.answers !== "object" || Array.isArray(input.answers)) return jsonError("invalid_request", 400);
    if (isTenantAuthEnabled(c.env) || authenticatedPrincipal?.role === "client") {
      if (!(await tenantPermitted(c, existing.clientId))) return jsonError("forbidden", 403);
    }
    if (existing.status !== "collecting_info") {
      if (Object.entries(input.answers).some(([fieldKey, answer]) => !isProcedureInformationAnswer(fieldKey, answer))) return jsonError("invalid_request", 400);
      return c.json({ procedure: mapProcedure(existing) });
    }
    const result = await procedureAnswer({ procedureId: c.req.param("id"), answers: input.answers }, { repository: procedureRepository(c.env), createId: id });
    if (result.outcome === "not_found") return jsonError("procedure_not_found", 404);
    if (result.outcome === "invalid_answers") return jsonError("invalid_request", 400);
    return c.json({ procedure: mapProcedure(result.procedure) });
  });
  app.post("/api/procedures/bulk-approve", async (c) => {
    const scope = effectiveClientId(c.req.raw, c.env);
    if (!isOffice(c) || !scope) return jsonError("client_id_required", 400);
    const input = await readJson<{ procedureCaseIds: string[] }>(c.req.raw);
    if (!input || !Array.isArray(input.procedureCaseIds)) return jsonError("invalid_request", 400);
    if (isTenantAuthEnabled(c.env) && !(await tenantPermitted(c, scope))) return jsonError("forbidden", 403);
    const result = await procedureBulkApprove(
      { procedureCaseIds: input.procedureCaseIds, clientId: scope, timestamp: now(), approvedBy: c.get("user")?.id ?? "office" },
      { repository: procedureRepository(c.env) },
    );
    return result.outcome === "partial_failure"
      ? c.json({ error: "bulk_approve_partial_failure", results: result.results }, 500)
      : c.json({ results: result.results });
  });
  app.put("/api/procedures/:id/draft", async (c) => {
    const user = c.get("user");
    if (!user?.tenantId) return jsonError("forbidden", 403);
    const procedure = await procedureRepository(c.env).find(c.req.param("id"));
    if (!procedure) return jsonError("not found", 404);
    if (!(await tenantPermitted(c, procedure.clientId))) return jsonError("forbidden", 403);
    const result = await procedureDraftEdit(
      { procedureCaseId: procedure.id, body: await readJson<unknown>(c.req.raw), editedBy: user.id, editedAt: now() },
      { repository: procedureRepository(c.env) },
    );
    if (!result.ok) {
      if (result.error === "missing_required_fields") return c.json({ error: result.error, missingFields: result.missingFields }, 400);
      return jsonError(result.error, result.error === "not_found" ? 404 : result.error === "not_editable" ? 409 : 400);
    }
    return c.json({
      procedureCaseId: procedure.id,
      draft: { status: result.draft.status, editedBy: result.draft.editedBy, editedAt: result.draft.editedAt },
      deadlineOn: result.deadlineOn,
    });
  });
};
