import { describe, expect, it } from "vitest";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const webhookEnv = (overrides: Record<string, string | undefined>) =>
  ({ TENANT_AUTH_ENABLED: "true", STRIPE_WEBHOOK_SECRET: "whsec_a", STRIPE_SECRET_KEY: "sk_a", ...overrides }) as never;

describe("Stripe webhook configuration with TENANT_AUTH_ENABLED on", () => {
  it.each([
    { name: "STRIPE_SECRET_KEY", env: { STRIPE_SECRET_KEY: undefined } },
    { name: "STRIPE_WEBHOOK_SECRET", env: { STRIPE_WEBHOOK_SECRET: undefined } },
  ])("names $name in the error and does not call Stripe when it is missing", async ({ name, env }) => {
    let stripeCalls = 0;
    const app = stripeBillingRoutes({
      sessionUserResolver: { resolve: async () => null },
      subscriptionRepository: { findByTenantId: async () => null, save: async () => {} },
      stripeClient: {
        createCheckoutSession: async () => ({ url: "" }),
        createBillingPortalSession: async () => ({ url: "" }),
        retrieveSubscription: async () => {
          stripeCalls += 1;
          throw new Error("must not be called");
        },
      },
      webhookSignatureVerifier: { verify: async () => true },
      webhookEventRepository: { claim: async () => "claimed", release: async () => {} },
      subscriptionEventStore: { commit: async () => {} },
      subscriptionChangeNotifier: { notify: async () => {} },
      unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
      tenantContractRepository: { findContractEndedAt: async () => null },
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
    } as never);
    const response = await app.request(
      "/api/stripe/webhook",
      {
        method: "POST",
        body: JSON.stringify({ id: "evt_c", type: "invoice.paid", data: { object: { id: "sub_a" } } }),
        headers: { "Stripe-Signature": "valid" },
      },
      webhookEnv(env),
    );
    expect(response.status).toBe(400);
    expect(await response.text()).toContain(`stripe_configuration_missing: ${name}`);
    expect(stripeCalls).toBe(0);
  });
});
