import { isTenantAuthEnabled } from "../../domain/tenant/tenant-auth-flag";
import { currentUser, jsonError, principal, type WorkerApp } from "../route-helpers";

export const registerMeRoutes = (app: WorkerApp) => {
  app.get("/api/me", (c) => {
    if (isTenantAuthEnabled(c.env)) {
      const user = currentUser(c);
      const scope = c.get("clientCompanyScope");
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
