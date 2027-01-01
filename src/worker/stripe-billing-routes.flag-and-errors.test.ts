import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../test-support/in-memory-stripe-event-ports";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const billingUser = { id: "user-billing", tenantId: "tenant-a", email: "billing@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
const activeSubscription = {
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status: "active",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
};
const deps = (overrides: Record<string, unknown> = {}, record: { verified: number } = { verified: 0 }, ports = inMemoryStripeEventPorts(null)) => ({
  sessionUserResolver: {
    resolve: async (token: string | null) => (token === "token-billing" ? { user: billingUser, grantedScopes: ["subscription-and-billing"] } : null),
  },
  subscriptionRepository: { findByTenantId: async () => null, save: async () => {} },
  stripeClient: {
    createCheckoutSession: async () => ({ url: "https://checkout.example/session" }),
    createBillingPortalSession: async () => ({ url: "https://portal.example/session" }),
    retrieveSubscription: async () => ({
      id: "sub_a",
      customerId: "cus_a",
      status: "active",
      tenantId: "tenant-a",
      currentPeriodStart: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    }),
  },
  webhookSignatureVerifier: {
    verify: async () => {
      record.verified += 1;
      return true;
    },
  },
  webhookEventRepository: ports.processedEvents,
  subscriptionEventStore: ports.eventStore,
  unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
  subscriptionChangeNotifier: { notify: async () => {} },
  tenantContractRepository: { findContractEndedAt: async () => null },
  checkoutAttemptRepository: { reserve: async () => true, findOpen: async () => null, recordUrl: async () => {}, release: async () => {} },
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
  newId: () => "attempt-id",
  clock: { nowUnixSeconds: () => 1_800_000_000 },
  ...overrides,
});
const bindings = { TENANT_AUTH_ENABLED: "true", STRIPE_PRICE_ID: "price_a", STRIPE_SECRET_KEY: "sk_a", STRIPE_WEBHOOK_SECRET: "whsec_a" } as never;
const cookie = { cookie: "__Host-session=token-billing" };

describe("Stripe billing routes with the flag OFF", () => {
  it.each([
    ["POST", "/api/stripe/webhook"],
    ["POST", "/api/billing/checkout-sessions"],
    ["POST", "/api/billing/portal-sessions"],
    ["GET", "/api/billing/subscription"],
  ])("answers %s %s with 404 and performs no Stripe work", async (method, path) => {
    const record = { verified: 0 };
    const ports = inMemoryStripeEventPorts(null);
    const response = await stripeBillingRoutes(deps({}, record, ports) as never).request(
      path,
      { method, headers: cookie, body: method === "GET" ? undefined : "{}" },
      { TENANT_AUTH_ENABLED: "false" } as never,
    );
    expect(response.status).toBe(404);
    expect(record).toEqual({ verified: 0 });
    expect(ports.commits).toEqual([]);
  });
});

describe("Stripe billing route error paths", () => {
  it("answers 500 and leaves the event unprocessed when applying the event fails", async () => {
    const ports = inMemoryStripeEventPorts(null);
    const failing = deps(
      {
        stripeClient: {
          ...(deps().stripeClient as object),
          retrieveSubscription: async () => Promise.reject(new Error("stripe unavailable")),
        },
      },
      { verified: 0 },
      ports,
    );
    const response = await stripeBillingRoutes(failing as never).request(
      "/api/stripe/webhook",
      {
        method: "POST",
        body: JSON.stringify({ id: "evt_a", type: "invoice.paid", data: { object: { id: "sub_a", customer: "cus_a" } } }),
        headers: { "Stripe-Signature": "valid" },
      },
      bindings,
    );
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "stripe_event_processing_failed" });
    expect(ports.commits).toEqual([]);
    expect(ports.claims.has("evt_a")).toBe(false);
  });

  it.each([
    ["invalid JSON", "{not json", 400],
    ["an event without an id", JSON.stringify({ type: "invoice.paid" }), 400],
  ])("rejects a verified webhook with %s", async (_label, body, status) => {
    const response = await stripeBillingRoutes(deps() as never).request(
      "/api/stripe/webhook",
      { method: "POST", body, headers: { "Stripe-Signature": "valid" } },
      bindings,
    );
    expect(response.status).toBe(status);
  });

  it("answers 502 when Stripe cannot create the Checkout session", async () => {
    const failing = deps({
      stripeClient: { ...(deps().stripeClient as object), createCheckoutSession: async () => Promise.reject(new Error("stripe down")) },
    });
    const response = await stripeBillingRoutes(failing as never).request("/api/billing/checkout-sessions", { method: "POST", headers: cookie }, bindings);
    expect(response.status).toBe(502);
    await expect(response.json()).resolves.toEqual({ error: "stripe_request_failed" });
  });

  it("answers 409 for a portal request when the tenant has no subscription", async () => {
    const response = await stripeBillingRoutes(deps() as never).request("/api/billing/portal-sessions", { method: "POST", headers: cookie }, bindings);
    expect(response.status).toBe(409);
  });

  it("answers 200 with the portal URL for an existing subscription", async () => {
    const response = await stripeBillingRoutes(
      deps({ subscriptionRepository: { findByTenantId: async () => activeSubscription as never, save: async () => {} } }) as never,
    ).request("/api/billing/portal-sessions", { method: "POST", headers: cookie }, bindings);
    expect(response.status).toBe(200);
  });
});
