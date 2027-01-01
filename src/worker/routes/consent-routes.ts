import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import { consentFind } from "../../domain/usecase/consent-find";
import { consentRecord } from "../../domain/usecase/consent-record";
import {
  consentRepository,
  currentUser,
  effectiveClientId,
  jsonError,
  now,
  ownClientIdOf,
  principal,
  readJson,
  tenantPermitted,
  type WorkerApp,
} from "../route-helpers";

export const registerConsentRoutes = (app: WorkerApp) => {
  app.post("/api/consents", async (c) => {
    if (c.get("clientCompanyScope")?.kind === "client") {
      const user = currentUser(c);
      const clientId = ownClientIdOf(c);
      const clientInput = await readJson<{ clientId?: unknown; noticeVersion?: unknown }>(c.req.raw);
      if (!user || clientId === null || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
      if (!clientInput || typeof clientInput.noticeVersion !== "string" || !clientInput.noticeVersion) return jsonError("invalid_request", 400);
      if (clientInput.clientId !== undefined && clientInput.clientId !== clientId) return jsonError("forbidden", 403);
      const ownRecord = await consentRecord(
        { clientId, noticeVersion: clientInput.noticeVersion, consentedBy: user.id, consentedAt: now() },
        { repository: consentRepository(c.env) },
      );
      return c.json(ownRecord.record, 201);
    }
    const input = await readJson<{ clientId: string; noticeVersion: string; consentedBy: string }>(c.req.raw);
    if (
      !input ||
      typeof input.clientId !== "string" ||
      !input.clientId ||
      typeof input.noticeVersion !== "string" ||
      !input.noticeVersion ||
      typeof input.consentedBy !== "string" ||
      !input.consentedBy
    )
      return jsonError("invalid_request", 400);
    if (
      isTenantAuthEnabled(c.env)
        ? !(await tenantPermitted(c, input.clientId))
        : (() => {
            const authenticatedPrincipal = principal(c.req.raw, c.env);
            return !authenticatedPrincipal || (authenticatedPrincipal.role === "client" && authenticatedPrincipal.clientId !== input.clientId);
          })()
    )
      return jsonError("forbidden", 403);
    const record = await consentRecord({ ...input, consentedAt: now() }, { repository: consentRepository(c.env) });
    return c.json(record.record, 201);
  });
  app.get("/api/consents", async (c) => {
    const clientId = effectiveClientId(c.req.raw, c.env) ?? ownClientIdOf(c);
    if (!clientId || !(await tenantPermitted(c, clientId))) return jsonError("forbidden", 403);
    const result = await consentFind({ clientId }, { repository: consentRepository(c.env) });
    return result.outcome === "not_found" ? jsonError("consent_not_found", 404) : c.json(result.record);
  });
};
