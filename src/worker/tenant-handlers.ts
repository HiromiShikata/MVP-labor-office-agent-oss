import type { Context } from "hono";
import { WebCryptoInitialPasswordGenerator } from "../adapter/crypto/WebCryptoInitialPasswordGenerator";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { D1AuditEventRepository } from "../adapter/d1/D1AuditEventRepository";
import { D1TenantRepository } from "../adapter/d1/D1TenantRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { createTenant } from "../domain/usecase/tenant-create";
import { listTenants } from "../domain/usecase/tenant-list";
import type { User } from "../domain/user/user";
import { isWebScreensEnabled } from "./web-screens-flag";

type HandlerContext = Context<{ Bindings: { DB: D1Database; WEB_SCREENS_ENABLED?: string }; Variables: { user: User | null } }>;
export const tenantListHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const result = await listTenants({ tenantRepository: new D1TenantRepository(c.env.DB) }, { actor });
  if (!result.ok) return c.json({ error: result.error }, 403);
  if (isWebScreensEnabled(c.env)) return c.json({ tenants: result.tenants });
  return c.json({ tenants: result.tenants.map(({ id, name, ownerEmail, createdAt }) => ({ id, name, ownerEmail, createdAt })) });
};
export const tenantCreateHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  let input: { name?: unknown; ownerName?: unknown; ownerEmail?: unknown };
  try {
    input = await c.req.json();
  } catch {
    return c.json({ error: "invalid_request" }, 400);
  }
  if (typeof input.name !== "string" || typeof input.ownerEmail !== "string") return c.json({ error: "invalid_request" }, 400);
  const result = await createTenant(
    {
      tenantRepository: new D1TenantRepository(c.env.DB),
      userRepository: new D1UserRepository(c.env.DB),
      passwordHasher: new WebCryptoPasswordHasher(),
      initialPasswordGenerator: new WebCryptoInitialPasswordGenerator(),
      auditEventRepository: new D1AuditEventRepository(c.env.DB),
    },
    {
      actor,
      name: input.name,
      ownerName: isWebScreensEnabled(c.env) && typeof input.ownerName === "string" ? input.ownerName : undefined,
      ownerEmail: input.ownerEmail,
    },
    new Date().toISOString(),
    () => crypto.randomUUID(),
  );
  if (!result.ok) return c.json({ error: result.error }, result.error === "forbidden" ? 403 : 400);
  if (!isWebScreensEnabled(c.env))
    return c.json({ tenant: { ...result.tenant, ownerEmail: result.owner.email }, owner: result.owner, initialPassword: result.initialPassword }, 201);
  return c.json(
    {
      tenant: { ...result.tenant, ownerName: typeof input.ownerName === "string" ? input.ownerName : null, ownerEmail: result.owner.email },
      owner: result.owner,
      initialPassword: result.initialPassword,
    },
    201,
  );
};
