import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import type { AgentRunRecord } from "../../domain/usecase/adapter-interface/repository/agent-run-repository";
import { agentRunGet } from "../../domain/usecase/agent-run-get";
import { agentRunList } from "../../domain/usecase/agent-run-list";
import type { Env } from "../route-helpers";
import {
  agentRunRepository,
  consultationRepository,
  isOffice,
  jsonError,
  parsePagination,
  procedureRepository,
  tenantPermitted,
  viewableClientIds,
  type WorkerApp,
} from "../route-helpers";

const agentRunClientId = async (env: Env, agentRun: AgentRunRecord) => {
  if (agentRun.consultationId) return (await consultationRepository(env).find(agentRun.consultationId))?.clientId ?? null;
  if (agentRun.procedureCaseId) return (await procedureRepository(env).find(agentRun.procedureCaseId))?.clientId ?? null;
  return null;
};

export const registerAgentRunRoutes = (app: WorkerApp) => {
  app.get("/api/agent-runs", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const consultationId = c.req.query("consultationId") ?? null;
    if (isTenantAuthEnabled(c.env)) {
      if (consultationId) {
        const consultation = await consultationRepository(c.env).find(consultationId);
        if (!consultation || !(await tenantPermitted(c, consultation.clientId))) return jsonError("forbidden", 403);
      }
      const clientIds = await viewableClientIds(c);
      const result = await agentRunList({ consultationId, clientIds, ...pagination }, { repository: agentRunRepository(c.env) });
      return c.json({ agentRuns: result.agentRuns, total: result.total });
    }
    const result = await agentRunList({ consultationId, ...pagination }, { repository: agentRunRepository(c.env) });
    return c.json({ agentRuns: result.agentRuns, total: result.total });
  });
  app.get("/api/agent-runs/:id", async (c) => {
    if (!isOffice(c)) return jsonError("forbidden", 403);
    const result = await agentRunGet({ id: c.req.param("id") }, { repository: agentRunRepository(c.env) });
    if (result.outcome === "not_found") return jsonError("agent_run_not_found", 404);
    if (isTenantAuthEnabled(c.env)) {
      const clientId = await agentRunClientId(c.env, result.agentRun);
      if (!clientId || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    }
    return c.json({ agentRun: result.agentRun });
  });
};
