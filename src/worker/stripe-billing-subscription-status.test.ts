import { describe, expect, it } from "vitest";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const billingUser = { id: "user-billing", tenantId: "tenant-a", email: "billing@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
const storedSubscription = {
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status: "canceled",
  currentPeriodStart: "2026-11-01T00:00:00.000Z",
  currentPeriodEnd: "2026-12-01T00:00:00.000Z",
  cancelAtPeriodEnd: true,
  updatedAt: "2026-12-01T00:00:00.000Z",
};
const statusRequest = (contractEndedAt: string | null) =>
  stripeBillingRoutes({
    sessionUserResolver: { resolve: async () => ({ user: billingUser, grantedScopes: [] }) },
    subscriptionRepository: { findByTenantId: async () => storedSubscription, save: async () => {} },
    stripeClient: {} as never,
    webhookSignatureVerifier: { verify: async () => true },
    webhookEventRepository: { claim: async () => "claimed", release: async () => {} },
    subscriptionEventStore: { commit: async () => {} },
    subscriptionChangeNotifier: { notify: async () => {} },
    unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
    tenantContractRepository: { findContractEndedAt: async () => contractEndedAt },
    checkoutAttemptRepository: {} as never,
    termsVersionRepository: {
      findCurrent: async (kind: string) => ({ id: `terms-${kind}`, kind, name: kind, effectiveAt: "2026-01-01T00:00:00.000Z", body: "" }),
    } as never,
    termsConsentRepository: {
      findByUserAndVersion: async (userId: string, termsVersionId: string) => ({
        id: "consent",
        tenantId: "tenant-a",
        userId,
        termsVersionId,
        kind: "terms-of-service",
        name: "terms",
        consentedAt: "2026-01-01T00:00:00.000Z",
      }),
    } as never,
    newId: () => "id",
    clock: { nowUnixSeconds: () => 1_800_000_000 },
  } as never).request("/api/billing/subscription", { headers: { cookie: "__Host-session=token" } }, { TENANT_AUTH_ENABLED: "true" } as never);

describe("GET /api/billing/subscription with TENANT_AUTH_ENABLED on", () => {
  it("returns the contract end and the export deadline 90 days after it", async () => {
    const body = await (await statusRequest("2026-12-01T00:00:00.000Z")).json();
    expect(body).toEqual({
      status: "canceled",
      currentPeriodEnd: "2026-12-01T00:00:00.000Z",
      cancelAtPeriodEnd: true,
      contractEndedAt: "2026-12-01T00:00:00.000Z",
      exportDeadlineAt: "2027-03-01T00:00:00.000Z",
    });
  });

  it("returns null for both while the contract has not ended", async () => {
    const body = await (await statusRequest(null)).json();
    expect(body).toMatchObject({ contractEndedAt: null, exportDeadlineAt: null });
  });
});
