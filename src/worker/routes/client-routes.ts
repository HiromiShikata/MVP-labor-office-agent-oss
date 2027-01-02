import { D1RoleRepository } from "../../adapter/d1/D1RoleRepository";
import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import type { ClientRecord } from "../../domain/usecase/adapter-interface/repository/client-repository";
import { clientGet } from "../../domain/usecase/client-get";
import { clientList } from "../../domain/usecase/client-list";
import {
  clientListViewableClientIds,
  clientRepository,
  currentUser,
  id,
  jsonError,
  parsePagination,
  principal,
  readJson,
  sessionViewableClientIds,
  tenantPermitted,
  type WorkerApp,
  workRuleRepository,
} from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

const mapClient = (item: ClientRecord) => item;

export const registerClientRoutes = (app: WorkerApp) => {
  app.get("/api/clients", async (c) => {
    if (isTenantAuthEnabled(c.env)) {
      const pagination = parsePagination(c.req.raw);
      if (!pagination) return jsonError("invalid_pagination", 400);
      const clientIds = isWebScreensEnabled(c.env) ? await clientListViewableClientIds(c) : await sessionViewableClientIds(c);
      const result = await clientList({ query: c.req.query("q") ?? "", ...pagination, clientIds }, { repository: clientRepository(c.env) });
      return c.json({ clients: result.clients.map(mapClient), total: result.total });
    }
    if (principal(c.req.raw, c.env)?.role !== "office") return jsonError("forbidden", 403);
    const pagination = parsePagination(c.req.raw);
    if (!pagination) return jsonError("invalid_pagination", 400);
    const result = await clientList({ query: c.req.query("q") ?? "", ...pagination }, { repository: clientRepository(c.env) });
    return c.json({ clients: result.clients.map(mapClient), total: result.total });
  });
  app.post("/api/clients", async (c) => {
    let tenantId: string | null = null;
    if (isTenantAuthEnabled(c.env)) {
      const user = currentUser(c);
      if (!user?.tenantId) return jsonError("forbidden", 403);
      tenantId = user.tenantId;
    } else if (principal(c.req.raw, c.env)?.role !== "office") return jsonError("forbidden", 403);
    const input = await readJson<{ name: string; prefecture: string; municipality: string; industry: string; employeeBand: string }>(c.req.raw);
    if (
      !input ||
      [input.name, input.prefecture, input.municipality, input.industry, input.employeeBand].some((value) => typeof value !== "string" || !value.trim())
    )
      return jsonError("invalid_request", 400);
    const repository = clientRepository(c.env);
    const findByRegistrationDetails = repository.findByRegistrationDetails;
    const register = repository.register;
    if (!findByRegistrationDetails || !register) throw new Error("Client repository does not support registration");
    const existing = await findByRegistrationDetails.call(repository, { ...input, tenantId });
    if (existing) return c.json({ client: existing }, 200);
    const result = await register.call(repository, { id: id(), ...input, tenantId });
    return c.json({ client: result.record }, result.created ? 201 : 200);
  });
  app.put("/api/clients/:id", async (c) => {
    if (isTenantAuthEnabled(c.env)) {
      const user = currentUser(c);
      if (!user?.tenantId) return jsonError("forbidden", 403);
      if (user.role !== "Owner") {
        const grants = await new D1RoleRepository(c.env.DB).listOperationsForUser(user.tenantId, user.id);
        if (!grants.some((grant) => grant.operation === "client-and-employee-register")) return jsonError("forbidden", 403);
      }
    } else if (principal(c.req.raw, c.env)?.role !== "office") return jsonError("forbidden", 403);
    const clientId = c.req.param("id");
    if (!(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    const input = await readJson<{ name: string; prefecture: string; municipality: string; industry: string; employeeBand: string }>(c.req.raw);
    if (
      !input ||
      [input.name, input.prefecture, input.municipality, input.industry, input.employeeBand].some((value) => typeof value !== "string" || !value.trim())
    )
      return jsonError("invalid_request", 400);
    const existing = await clientGet({ id: clientId }, { repository: clientRepository(c.env) });
    if (existing.outcome === "not_found") return jsonError("client_not_found", 404);
    const updated = await clientRepository(c.env).update?.({
      id: clientId,
      name: input.name,
      prefecture: input.prefecture,
      municipality: input.municipality,
      industry: input.industry,
      employeeBand: input.employeeBand,
    });
    if (!updated) return jsonError("client_not_found", 404);
    return c.json({ client: mapClient(updated) });
  });
  app.get("/api/clients/:id/work-rules", async (c) => {
    const result = await clientGet({ id: c.req.param("id") }, { repository: clientRepository(c.env) });
    if (result.outcome === "not_found") return jsonError("client_not_found", 404);
    if (!(await tenantPermitted(c, result.client.id))) return jsonError("forbidden", 403);
    const workRules = await workRuleRepository(c.env).listByClient(result.client.id);
    return c.json({ workRules, total: workRules.length });
  });
  app.get("/api/clients/:id", async (c) => {
    const result = await clientGet({ id: c.req.param("id") }, { repository: clientRepository(c.env) });
    if (result.outcome === "not_found") return jsonError("client_not_found", 404);
    if (!(await tenantPermitted(c, result.client.id))) return jsonError("forbidden", 403);
    return c.json({ client: mapClient(result.client) });
  });
};
