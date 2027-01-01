import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../test-support/in-memory-stripe-event-ports";
import app from "./index";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const billingUser = { id: "user-billing", tenantId: "tenant-a", email: "billing@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
const sessions: Record<string, { user: unknown; grantedScopes: string[] }> = {
  "token-billing": { user: billingUser, grantedScopes: ["subscription-and-billing"] },
  "token-no-billing": { user: { ...billingUser, id: "user-no-billing" }, grantedScopes: ["procedure"] },
};
const openCheckoutAttempts = () => ({
  reserve: async () => true,
  findOpen: async () => null,
  recordUrl: async () => {},
  release: async () => {},
});
const deps = (subscription: unknown = null, ports = inMemoryStripeEventPorts(null)) => ({
  sessionUserResolver: { resolve: async (token: string | null) => (token === null ? null : (sessions[token] ?? null)) },
  subscriptionRepository: { findByTenantId: async () => subscription, save: async () => {} },
  stripeClient: {
    createCheckoutSession: async () => ({ url: "https://checkout.example/session" }),
    createBillingPortalSession: async () => ({ url: "https://portal.example/session" }),
    retrieveSubscription: async () => ({}),
  },
  webhookSignatureVerifier: { verify: async () => true },
  webhookEventRepository: ports.processedEvents,
  subscriptionEventStore: ports.eventStore,
  unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
  subscriptionChangeNotifier: { notify: async () => {} },
  tenantContractRepository: { findContractEndedAt: async () => null },
  checkoutAttemptRepository: openCheckoutAttempts(),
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
});
const bindings = {
  TENANT_AUTH_ENABLED: "true",
  STRIPE_PRICE_ID: "price_a",
  STRIPE_SECRET_KEY: "sk_a",
  STRIPE_WEBHOOK_SECRET: "whsec_a",
} as never;
const request = (path: string, options: RequestInit = {}, subscription: unknown = null) =>
  stripeBillingRoutes(deps(subscription) as never).request(path, options, bindings);

describe("Stripe billing routes", () => {
  it("rejects an invalid webhook signature and does not process it", async () => {
    const app = stripeBillingRoutes({ ...deps(), webhookSignatureVerifier: { verify: async () => false } } as never);
    const response = await app.request("/api/stripe/webhook", { method: "POST", body: "{}" }, bindings);
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error: "invalid_stripe_signature" });
  });

  it("accepts a valid webhook without a session cookie", async () => {
    const response = await request("/api/stripe/webhook", {
      method: "POST",
      body: JSON.stringify({ id: "evt_a", type: "invoice.paid" }),
      headers: { "Stripe-Signature": "valid" },
    });
    expect(response.status).toBe(200);
  });

  it("answers 409 and leaves the event unapplied while the same event is still being applied", async () => {
    const ports = inMemoryStripeEventPorts(null);
    ports.claims.set("evt_busy", { claimedAt: new Date(1_800_000_000 * 1000).toISOString(), processed: false });
    const response = await stripeBillingRoutes(deps(null, ports) as never).request(
      "/api/stripe/webhook",
      { method: "POST", body: JSON.stringify({ id: "evt_busy", type: "invoice.paid" }), headers: { "Stripe-Signature": "valid" } },
      bindings,
    );
    expect(response.status).toBe(409);
    expect(ports.commits).toEqual([]);
  });

  it("replays a contract start after the first delivery fails during audit recording", async () => {
    let ownerExists = false;
    const ports = inMemoryStripeEventPorts(null, { failCommit: () => !ownerExists });
    const changes: Array<{ kind: string; tenantId: string }> = [];
    const dependencies = {
      ...deps(null, ports),
      stripeClient: {
        createCheckoutSession: async () => ({ url: "https://checkout.example/session" }),
        createBillingPortalSession: async () => ({ url: "https://portal.example/session" }),
        retrieveSubscription: async () => ({
          id: "sub_a",
          customerId: "cus_a",
          status: "active" as const,
          tenantId: "tenant-a",
          currentPeriodStart: "2026-12-01T00:00:00.000Z",
          currentPeriodEnd: "2027-01-01T00:00:00.000Z",
          cancelAtPeriodEnd: false,
        }),
      },
      subscriptionChangeNotifier: {
        notify: async (change: { kind: string; tenantId: string }) => {
          changes.push(change);
        },
      },
      tenantContractRepository: {
        findContractEndedAt: async () => null,
      },
    };
    const billing = stripeBillingRoutes(dependencies as never);
    const eventRequest = () =>
      billing.request(
        "/api/stripe/webhook",
        {
          method: "POST",
          body: JSON.stringify({ id: "evt_started", type: "checkout.session.completed", data: { object: { id: "sub_a", customer: "cus_a" } } }),
          headers: { "Stripe-Signature": "valid" },
        },
        { TENANT_AUTH_ENABLED: "true", STRIPE_SECRET_KEY: "sk_a", STRIPE_WEBHOOK_SECRET: "whsec_a" } as never,
      );

    const failed = await eventRequest();
    expect(failed.status).toBe(500);
    ownerExists = true;
    const replayed = await eventRequest();

    expect(replayed.status).toBe(200);
    expect(ports.subscription).toMatchObject({ status: "active", stripeSubscriptionId: "sub_a" });
    expect(changes).toEqual([{ kind: "started", tenantId: "tenant-a" }]);
    expect(ports.contractEndWrites).toEqual([{ tenantId: "tenant-a", endedAt: null }]);
  });

  it.each([["active"], ["past_due"]])("rejects checkout for an entitled %s tenant with a reason", async (status) => {
    const response = await request(
      "/api/billing/checkout-sessions",
      { method: "POST", headers: { cookie: "__Host-session=token-billing" } },
      { tenantId: "tenant-a", status },
    );
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toEqual({ error: expect.any(String) });
  });

  it.each([[null], ["canceled"], ["unpaid"]])("starts checkout for %s contract state", async (status) => {
    const response = await request(
      "/api/billing/checkout-sessions",
      { method: "POST", headers: { cookie: "__Host-session=token-billing" } },
      status === null ? null : { tenantId: "tenant-a", status },
    );
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ url: "https://checkout.example/session" });
  });

  it.each([
    { name: "accepts a new attempt after an incomplete attempt", subscription: null, requestCount: 2, expectedStatuses: [200, 200] },
    {
      name: "refuses a new attempt for an active subscription",
      subscription: { tenantId: "tenant-a", status: "active" },
      requestCount: 1,
      expectedStatuses: [409],
    },
  ])("$name", async ({ subscription, requestCount, expectedStatuses }) => {
    let checkoutAttempts = 0;
    const responseStatuses: number[] = [];
    const dependencies = deps(subscription);
    dependencies.stripeClient.createCheckoutSession = async () => {
      checkoutAttempts += 1;
      return { url: `https://checkout.example/session-${checkoutAttempts}` };
    };

    for (let attempt = 0; attempt < requestCount; attempt += 1) {
      const response = await stripeBillingRoutes(dependencies as never).request(
        "/api/billing/checkout-sessions",
        { method: "POST", headers: { cookie: "__Host-session=token-billing" } },
        bindings,
      );
      responseStatuses.push(response.status);
    }

    expect(responseStatuses).toEqual(expectedStatuses);
    expect(checkoutAttempts).toBe(subscription === null ? 2 : 0);
  });

  it("returns portal and subscription responses", async () => {
    const portal = await request(
      "/api/billing/portal-sessions",
      { method: "POST", headers: { cookie: "__Host-session=token-billing" } },
      { tenantId: "tenant-a", stripeCustomerId: "cus_a", status: "active" },
    );
    expect(portal.status).toBe(200);
    await expect(portal.json()).resolves.toEqual({ url: "https://portal.example/session" });
    const subscription = await request(
      "/api/billing/subscription",
      { headers: { cookie: "__Host-session=token-billing" } },
      { status: "active", currentPeriodEnd: "2027-01-01T00:00:00.000Z", cancelAtPeriodEnd: false },
    );
    await expect(subscription.json()).resolves.toMatchObject({
      status: "active",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
    });
  });

  it.each([[null], ["canceled"], ["active"]])("rejects checkout without the subscription-and-billing permission for %s contract state", async (status) => {
    const response = await request(
      "/api/billing/checkout-sessions",
      { method: "POST", headers: { cookie: "__Host-session=token-no-billing" } },
      status === null ? null : { tenantId: "tenant-a", status },
    );
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: expect.any(String) });
  });

  it.each([["STRIPE_PRICE_ID"], ["STRIPE_SECRET_KEY"], ["STRIPE_WEBHOOK_SECRET"]])("reports missing %s configuration", async (binding) => {
    const withoutBinding = { ...(bindings as Record<string, string>) };
    delete withoutBinding[binding];
    const response = await stripeBillingRoutes(deps() as never).request(
      "/api/billing/checkout-sessions",
      { method: "POST", headers: { cookie: "__Host-session=token-billing" } },
      withoutBinding as never,
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(response.status).toBeLessThan(600);
    await expect(response.text()).resolves.toContain(binding);
  });

  it("keeps routes absent and Basic auth behavior unchanged when the flag is off", async () => {
    const response = await app.request("/api/billing/subscription", {}, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).toBe(401);
    const auth = await app.request("/api/billing/subscription", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(auth.status).not.toBe(200);
  });
});
