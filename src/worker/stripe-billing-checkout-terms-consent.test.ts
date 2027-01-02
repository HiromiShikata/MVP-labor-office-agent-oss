import { describe, expect, it } from "vitest";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const billingUser = { id: "user-billing", tenantId: "tenant-a", email: "billing@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
const env = { TENANT_AUTH_ENABLED: "true", STRIPE_PRICE_ID: "price_a", STRIPE_SECRET_KEY: "sk_a", STRIPE_WEBHOOK_SECRET: "whsec_a" } as never;
const cookie = { cookie: "__Host-session=token-billing" };

const publishedVersions = { "terms-of-service": "terms-v1", "privacy-policy": "privacy-v1" } as const;

const routesFor = (options: { acceptedVersionIds: readonly string[]; createdSessions: { count: number } }) =>
  stripeBillingRoutes({
    waitMs: async () => {},
    sessionUserResolver: {
      resolve: async (token: string | null) => (token === "token-billing" ? { user: billingUser, grantedScopes: ["subscription-and-billing"] } : null),
    },
    subscriptionRepository: { findByTenantId: async () => null, save: async () => {} },
    stripeClient: {
      createCheckoutSession: async () => {
        options.createdSessions.count += 1;
        return { url: "https://checkout.example/1" };
      },
      createBillingPortalSession: async () => ({ url: "https://portal.example/session" }),
      retrieveSubscription: async () => ({}),
    },
    checkoutAttemptRepository: {
      reserve: async () => true,
      findOpen: async () => null,
      recordUrl: async () => {},
      release: async () => {},
    },
    termsVersionRepository: {
      findCurrent: async (kind: keyof typeof publishedVersions) => ({
        id: publishedVersions[kind],
        kind,
        name: kind,
        effectiveAt: "2026-01-01T00:00:00.000Z",
        body: "",
      }),
    },
    termsConsentRepository: {
      findByUserAndVersion: async (userId: string, termsVersionId: string) =>
        options.acceptedVersionIds.includes(termsVersionId)
          ? { id: "consent", tenantId: "tenant-a", userId, termsVersionId, kind: "terms-of-service", name: "terms", consentedAt: "2026-01-01T00:00:00.000Z" }
          : null,
    },
    webhookSignatureVerifier: { verify: async () => true },
    webhookEventRepository: { claim: async () => true, release: async () => {} },
    subscriptionEventStore: { commit: async () => {} },
    subscriptionChangeNotifier: { notify: async () => {} },
    unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
    tenantContractRepository: { findContractEndedAt: async () => null },
    newId: () => "attempt-1",
    clock: { nowUnixSeconds: () => Date.parse("2026-12-29T00:00:00.000Z") / 1000 },
  } as never);

const startCheckout = (acceptedVersionIds: readonly string[]) => {
  const createdSessions = { count: 0 };
  const app = routesFor({ acceptedVersionIds, createdSessions });
  return { createdSessions, response: app.request("/api/billing/checkout-sessions", { method: "POST", headers: cookie }, env) };
};

describe("POST /api/billing/checkout-sessions requires current terms consent", () => {
  it("answers 403 naming the missing terms kind and starts no Stripe Checkout when the user accepted no current version", async () => {
    const { createdSessions, response } = startCheckout([]);
    const res = await response;
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "terms_consent_required:terms-of-service" });
    expect(createdSessions.count).toBe(0);
  });

  it("answers 403 naming privacy-policy when only the terms of service were accepted", async () => {
    const { createdSessions, response } = startCheckout([publishedVersions["terms-of-service"]]);
    const res = await response;
    expect(res.status).toBe(403);
    expect(await res.json()).toEqual({ error: "terms_consent_required:privacy-policy" });
    expect(createdSessions.count).toBe(0);
  });

  it("starts Checkout when the current terms of service and privacy policy were both accepted", async () => {
    const { createdSessions, response } = startCheckout([publishedVersions["terms-of-service"], publishedVersions["privacy-policy"]]);
    const res = await response;
    expect(res.status).toBe(200);
    expect(createdSessions.count).toBe(1);
  });
});
