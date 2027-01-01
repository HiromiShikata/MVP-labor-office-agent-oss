import { describe, expect, it } from "vitest";
import type { Subscription, SubscriptionStatus } from "../domain/billing/subscription";
import type { User } from "../domain/user/user";
import { tenantSubscriptionDenial } from "./tenant-subscription-gate";

type UserKind = "anonymous" | "tenant member" | "SuperAdmin";
const userOf = (kind: UserKind): User | null => {
  if (kind === "anonymous") return null;
  if (kind === "SuperAdmin") return { id: "admin", tenantId: null, email: "admin@example.test", role: "SuperAdmin", createdAt: "2026-01-01T00:00:00.000Z" };
  return { id: "member", tenantId: "tenant-a", email: "member@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
};
const repository = (status: SubscriptionStatus | null) => ({
  findByTenantId: async (): Promise<Subscription | null> =>
    status === null
      ? null
      : {
          tenantId: "tenant-a",
          stripeCustomerId: "cus_a",
          stripeSubscriptionId: "sub_a",
          status,
          currentPeriodStart: "2026-12-01T00:00:00.000Z",
          currentPeriodEnd: "2027-01-01T00:00:00.000Z",
          cancelAtPeriodEnd: false,
          updatedAt: "2026-12-01T00:00:00.000Z",
        },
  save: async () => {},
});

describe("tenantSubscriptionDenial", () => {
  it.each([
    { label: "flag OFF, unpaid tenant", flag: "false", path: "/api/procedures", status: "unpaid", kind: "tenant member", denied: false },
    { label: "flag ON, unpaid tenant", flag: "true", path: "/api/procedures", status: "unpaid", kind: "tenant member", denied: true },
    { label: "flag ON, tenant without subscription", flag: "true", path: "/api/procedures", status: null, kind: "tenant member", denied: true },
    { label: "flag ON, SuperAdmin without tenant", flag: "true", path: "/api/procedures", status: null, kind: "SuperAdmin", denied: false },
    { label: "flag ON, billing route", flag: "true", path: "/api/billing/checkout-sessions", status: null, kind: "tenant member", denied: false },
    { label: "flag ON, webhook route", flag: "true", path: "/api/stripe/webhook", status: null, kind: "anonymous", denied: false },
    { label: "flag ON, non-API path", flag: "true", path: "/", status: null, kind: "anonymous", denied: false },
  ] as const)("$label is denied: $denied", async ({ flag, path, status, kind, denied }) => {
    const denial = await tenantSubscriptionDenial({ path, env: { TENANT_AUTH_ENABLED: flag }, user: userOf(kind), subscriptionRepository: repository(status) });
    expect(denial !== null).toBe(denied);
    if (denial) expect(denial.status).toBe(403);
  });

  it.each([
    ["/api/terms/consent", null],
    ["/api/application/status", null],
    ["/api/tenant/users", 403],
  ] as const)("keeps %s reachable without a subscription when tenant auth is enabled", async (path, expectedStatus) => {
    const denial = await tenantSubscriptionDenial({
      path,
      env: { TENANT_AUTH_ENABLED: "true" },
      user: userOf("tenant member"),
      subscriptionRepository: repository(null),
    });

    expect(denial?.status ?? null).toBe(expectedStatus);
  });
});
