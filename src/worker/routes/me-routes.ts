import { D1RoleRepository } from "../../adapter/d1/D1RoleRepository";
import { effectiveRoleOperations } from "../../domain/role/effective-role-operations";
import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import { currentUser, jsonError, principal, type WorkerApp } from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

export const registerMeRoutes = (app: WorkerApp) => {
  app.get("/api/me", async (c) => {
    if (isTenantAuthEnabled(c.env)) {
      const user = currentUser(c);
      const scope = c.get("clientCompanyScope");
      if (isWebScreensEnabled(c.env)) {
        if (!user) return jsonError("unauthorized", 401);
        const repository = new D1RoleRepository(c.env.DB);
        const grantedScopes = user.tenantId ? await repository.listScopesForUser(user.tenantId, user.id) : [];
        const grantedOperations = user.tenantId ? await repository.listOperationsForUser(user.tenantId, user.id) : [];
        const operations = effectiveRoleOperations({ actor: user, grantedScopes, grantedOperations });
        const kind = scope?.kind === "client" ? "client" : "office";
        const clientId = scope?.kind === "client" ? scope.clientId : null;
        return c.json({ id: user.id, tenantId: user.tenantId, email: user.email, role: user.role, operations, kind, clientId });
      }
      return user
        ? c.json({
            id: user.id,
            tenantId: user.tenantId,
            email: user.email,
            role: user.role,
            ...(scope?.kind === "client" ? { clientId: scope.clientId } : {}),
          })
        : jsonError("unauthorized", 401);
    }
    const authenticatedPrincipal = principal(c.req.raw, c.env);
    return authenticatedPrincipal ? c.json(authenticatedPrincipal) : jsonError("unauthorized", 403);
  });
};
