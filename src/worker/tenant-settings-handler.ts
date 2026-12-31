import type { Context } from "hono";
import { D1TenantRepository } from "../adapter/d1/D1TenantRepository";
import { D1TenantSettingsRepository } from "../adapter/d1/D1TenantSettingsRepository";
import { getTenantSettings, updateTenantSettings } from "../domain/usecase/tenant-settings";
import type { User } from "../domain/user/user";

type HandlerContext = Context<{ Bindings: { DB: D1Database }; Variables: { user: User | null } }>;

const ports = (db: D1Database) => ({
  tenantRepository: new D1TenantRepository(db),
  tenantSettingsRepository: new D1TenantSettingsRepository(db),
});

export const tenantSettingsGetHandler = async (c: HandlerContext) => {
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const result = await getTenantSettings(ports(c.env.DB), { actor });
  return result.ok ? c.json(result.settings) : c.json({ error: result.error }, 403);
};

export const tenantSettingsUpdateHandler = async (c: HandlerContext) => {
  let input: unknown;
  try {
    input = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  if (typeof input !== "object" || input === null) return c.json({ error: "invalid_body" }, 400);
  const actor = c.get("user");
  if (!actor) return c.json({ error: "forbidden" }, 403);
  const body = input as Record<string, unknown>;
  const result = await updateTenantSettings(ports(c.env.DB), {
    actor,
    officeName: body.officeName,
    notificationEmail: body.notificationEmail,
    consultationAutoAnswer: body.consultationAutoAnswer,
  });
  return result.ok ? c.json(result.settings) : c.json({ error: result.error }, result.error === "forbidden" ? 403 : 400);
};
