import { WebCryptoInitialPasswordGenerator } from "../../adapter/crypto/WebCryptoInitialPasswordGenerator";
import { WebCryptoPasswordHasher } from "../../adapter/crypto/WebCryptoPasswordHasher";
import { D1AuditEventRepository } from "../../adapter/d1/D1AuditEventRepository";
import { D1OrganizationRepository } from "../../adapter/d1/D1OrganizationRepository";
import { D1TenantOwnerRepository } from "../../adapter/d1/D1TenantOwnerRepository";
import { D1TenantRepository } from "../../adapter/d1/D1TenantRepository";
import { replaceTenantOwner } from "../../domain/usecase/tenant-owner-replace";
import { currentUser, id, jsonError, now, readJson, userRepository, type WorkerApp } from "../route-helpers";
import { isWebScreensEnabled } from "../web-screens-flag";

export const registerTenantOwnerRoutes = (app: WorkerApp) => {
  app.put("/api/tenants/:id/owner", async (c, next) => {
    if (!isWebScreensEnabled(c.env)) return next();
    const actor = currentUser(c);
    if (actor?.role !== "SuperAdmin") return jsonError("forbidden", 403);
    const input = await readJson<{ ownerName?: unknown; ownerEmail?: unknown }>(c.req.raw);
    if (!input || typeof input.ownerName !== "string" || typeof input.ownerEmail !== "string") return jsonError("invalid_request", 400);
    const result = await replaceTenantOwner(
      {
        tenantRepository: new D1TenantRepository(c.env.DB),
        tenantOwnerRepository: new D1TenantOwnerRepository(c.env.DB),
        userRepository: userRepository(c.env),
        organizationRepository: new D1OrganizationRepository(c.env.DB),
        passwordHasher: new WebCryptoPasswordHasher(),
        initialPasswordGenerator: new WebCryptoInitialPasswordGenerator(),
        auditEventRepository: new D1AuditEventRepository(c.env.DB),
      },
      { actor, tenantId: c.req.param("id"), ownerName: input.ownerName, ownerEmail: input.ownerEmail },
      now(),
      id,
    );
    if (!result.ok) return jsonError(result.error, result.error === "tenant_not_found" ? 404 : result.error === "forbidden" ? 403 : 400);
    return c.json({ tenant: result.tenant, initialPassword: result.initialPassword });
  });
};
