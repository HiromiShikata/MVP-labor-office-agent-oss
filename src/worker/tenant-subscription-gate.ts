import { Hono } from "hono";
import { isTenantEntitled } from "../domain/billing/subscription";
import type { SubscriptionRepository } from "../domain/billing/subscription-repository";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import type { User } from "../domain/user/user";

const UNGATED_EXACT_PATHS = ["/api/tenant/data-export", "/api/stripe/webhook", "/health", "/api/notice"];
const UNGATED_PREFIXES = ["/api/auth/", "/api/billing/", "/api/terms/", "/api/application/"];

export const isTenantSubscriptionGated = (path: string) =>
  path.startsWith("/api/") && !UNGATED_EXACT_PATHS.includes(path) && !UNGATED_PREFIXES.some((prefix) => path.startsWith(prefix));

export async function tenantSubscriptionDenial(input: {
  path: string;
  env: { TENANT_AUTH_ENABLED?: string };
  user: User | null;
  subscriptionRepository: SubscriptionRepository;
}): Promise<Response | null> {
  if (!isTenantAuthEnabled(input.env) || !isTenantSubscriptionGated(input.path)) return null;
  if (input.user?.role === "SuperAdmin") return null;
  const subscription = await input.subscriptionRepository.findByTenantId(input.user?.tenantId ?? null);
  if (isTenantEntitled(subscription)) return null;
  const reason = subscription === null ? "subscription_required" : `subscription_inactive:${subscription.status}`;
  return new Response(JSON.stringify({ error: reason }), { status: 403, headers: { "content-type": "application/json" } });
}

export const tenantSubscriptionGate = (deps: { subscriptionRepository: SubscriptionRepository }) => {
  const app = new Hono<{ Bindings: { TENANT_AUTH_ENABLED?: string }; Variables: { user: User | null } }>();
  app.use("*", async (c, next) => {
    const denial = await tenantSubscriptionDenial({
      path: new URL(c.req.url).pathname,
      env: c.env,
      user: c.get("user") ?? null,
      subscriptionRepository: deps.subscriptionRepository,
    });
    if (denial) return denial;
    await next();
  });
  return app;
};
