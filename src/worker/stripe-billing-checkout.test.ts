import { describe, expect, it } from "vitest";
import { stripeBillingRoutes } from "./stripe-billing-routes";

const billingUser = { id: "user-billing", tenantId: "tenant-a", email: "billing@example.test", role: null, createdAt: "2026-01-01T00:00:00.000Z" };
const env = { TENANT_AUTH_ENABLED: "true", STRIPE_PRICE_ID: "price_a", STRIPE_SECRET_KEY: "sk_a", STRIPE_WEBHOOK_SECRET: "whsec_a" } as never;
const cookie = { cookie: "__Host-session=token-billing" };
const startAt = Date.parse("2026-12-29T00:00:00.000Z");

const checkoutAttemptsInMemory = () => {
  const rows = new Map<string, { attemptId: string; checkoutUrl: string | null; expiresAtIso: string }>();
  return {
    rows,
    reserve: async (input: { tenantId: string; attemptId: string; nowIso: string; leaseEndsAtIso: string }) => {
      const row = rows.get(input.tenantId);
      if (row !== undefined && row.expiresAtIso > input.nowIso) return false;
      rows.set(input.tenantId, { attemptId: input.attemptId, checkoutUrl: null, expiresAtIso: input.leaseEndsAtIso });
      return true;
    },
    findOpen: async (input: { tenantId: string; nowIso: string }) => {
      const row = rows.get(input.tenantId);
      return row !== undefined && row.expiresAtIso > input.nowIso ? { attemptId: row.attemptId, checkoutUrl: row.checkoutUrl } : null;
    },
    recordUrl: async (input: { tenantId: string; attemptId: string; checkoutUrl: string; reuseEndsAtIso: string }) => {
      const row = rows.get(input.tenantId);
      if (row?.attemptId === input.attemptId) Object.assign(row, { checkoutUrl: input.checkoutUrl, expiresAtIso: input.reuseEndsAtIso });
    },
    release: async (input: { tenantId: string; attemptId: string }) => {
      const row = rows.get(input.tenantId);
      if (row?.attemptId === input.attemptId && row.checkoutUrl === null) rows.delete(input.tenantId);
    },
  };
};

const stripeWithIdempotencyKeys = () => {
  const sessionsByKey = new Map<string, string>();
  const state = { calls: 0, failNext: false };
  return {
    state,
    sessionsCreated: () => sessionsByKey.size,
    client: {
      createCheckoutSession: async (input: { idempotencyKey: string }) => {
        state.calls += 1;
        if (state.failNext) {
          state.failNext = false;
          throw new Error("stripe unavailable");
        }
        const existing = sessionsByKey.get(input.idempotencyKey);
        if (existing !== undefined) return { url: existing };
        const url = `https://checkout.example/${sessionsByKey.size + 1}`;
        sessionsByKey.set(input.idempotencyKey, url);
        return { url };
      },
      createBillingPortalSession: async () => ({ url: "https://portal.example/session" }),
      retrieveSubscription: async () => ({}),
    },
  };
};

const routesFor = (options: {
  attempts: ReturnType<typeof checkoutAttemptsInMemory>;
  stripe: ReturnType<typeof stripeWithIdempotencyKeys>;
  nowMs: { value: number };
  waitMs?: (ms: number) => Promise<void>;
}) =>
  stripeBillingRoutes({
    waitMs: options.waitMs ?? (async () => {}),
    sessionUserResolver: {
      resolve: async (token: string | null) => (token === "token-billing" ? { user: billingUser, grantedScopes: ["subscription-and-billing"] } : null),
    },
    subscriptionRepository: { findByTenantId: async () => null, save: async () => {} },
    stripeClient: options.stripe.client,
    checkoutAttemptRepository: options.attempts,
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
    newId: (() => {
      let next = 0;
      return () => `attempt-${++next}`;
    })(),
    webhookSignatureVerifier: { verify: async () => true },
    webhookEventRepository: { claim: async () => true, release: async () => {} },
    subscriptionEventStore: { commit: async () => {} },
    subscriptionChangeNotifier: { notify: async () => {} },
    unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
    tenantContractRepository: { findContractEndedAt: async () => null },
    clock: { nowUnixSeconds: () => options.nowMs.value / 1000 },
  } as never);

const post = (app: ReturnType<typeof routesFor>) => app.request("/api/billing/checkout-sessions", { method: "POST", headers: cookie }, env);
const bodyUrl = async (response: Response) => ((await response.json()) as { url: string }).url;

describe("Stripe Checkout start with TENANT_AUTH_ENABLED on", () => {
  it("gives two simultaneous starts one Checkout session and the same URL to both", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const app = routesFor({ attempts, stripe, nowMs: { value: startAt } });
    const [first, second] = await Promise.all([post(app), post(app)]);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await bodyUrl(second)).toBe(await bodyUrl(first));
    expect(stripe.sessionsCreated()).toBe(1);
  });

  it("returns the open session URL to a later start without calling Stripe again", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const app = routesFor({ attempts, stripe, nowMs: { value: startAt } });
    const url = await bodyUrl(await post(app));
    expect(await bodyUrl(await post(app))).toBe(url);
    expect(stripe.state.calls).toBe(1);
  });

  it("lets the tenant start again after the Stripe call failed", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const app = routesFor({ attempts, stripe, nowMs: { value: startAt } });
    stripe.state.failNext = true;
    expect((await post(app)).status).toBe(502);
    expect((await post(app)).status).toBe(200);
    expect(stripe.sessionsCreated()).toBe(1);
  });

  it("lets the tenant start again once the open session window has passed", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const nowMs = { value: startAt };
    const app = routesFor({ attempts, stripe, nowMs });
    const first = await bodyUrl(await post(app));
    nowMs.value = startAt + 24 * 60 * 60 * 1000;
    const second = await bodyUrl(await post(app));
    expect(second).not.toBe(first);
    expect(stripe.sessionsCreated()).toBe(2);
  });

  it("returns the URL that the first start records to a second start that arrived while it was being created", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const createSession = stripe.client.createCheckoutSession;
    let finishFirst = (): void => {};
    const firstFinishing = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    stripe.client.createCheckoutSession = async (input) => {
      await firstFinishing;
      return createSession(input);
    };
    const app = routesFor({
      attempts,
      stripe,
      nowMs: { value: startAt },
      waitMs: async () => {
        finishFirst();
        await new Promise((resolve) => setTimeout(resolve, 0));
      },
    });
    const firstResponse = post(app);
    while (!attempts.rows.has("tenant-a")) await new Promise((resolve) => setTimeout(resolve, 0));
    const second = await post(app);
    const first = await firstResponse;
    expect(second.status).toBe(200);
    expect(first.status).toBe(200);
    expect(await bodyUrl(second)).toBe(await bodyUrl(first));
    expect(stripe.sessionsCreated()).toBe(1);
  });

  it("answers 409 checkout_in_progress when no URL appears while a second start waits", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    stripe.client.createCheckoutSession = () => new Promise(() => {});
    const waits: number[] = [];
    const app = routesFor({
      attempts,
      stripe,
      nowMs: { value: startAt },
      waitMs: async (ms) => {
        waits.push(ms);
      },
    });
    void post(app);
    while (!attempts.rows.has("tenant-a")) await new Promise((resolve) => setTimeout(resolve, 0));
    const second = await post(app);
    expect(second.status).toBe(409);
    expect(await second.json()).toEqual({ error: "checkout_in_progress" });
    expect(waits.length).toBeGreaterThan(0);
  });
});

describe("POST /api/billing/checkout-sessions while Stripe is slow", () => {
  it("returns the URL of the first start to a second start when Stripe takes longer than the first short wait", async () => {
    const attempts = checkoutAttemptsInMemory();
    const stripe = stripeWithIdempotencyKeys();
    const createSession = stripe.client.createCheckoutSession;
    let polls = 0;
    let finishFirst = (): void => {};
    const firstFinishing = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    stripe.client.createCheckoutSession = async (input) => {
      await firstFinishing;
      return createSession(input);
    };
    const app = routesFor({
      attempts,
      stripe,
      nowMs: { value: startAt },
      waitMs: async () => {
        polls += 1;
        if (polls === 20) finishFirst();
        await new Promise((resolve) => setTimeout(resolve, 0));
      },
    });
    const firstResponse = post(app);
    while (!attempts.rows.has("tenant-a")) await new Promise((resolve) => setTimeout(resolve, 0));
    const second = await post(app);
    const first = await firstResponse;
    expect(second.status).toBe(200);
    expect(await bodyUrl(second)).toBe(await bodyUrl(first));
    expect(stripe.sessionsCreated()).toBe(1);
  });
});
