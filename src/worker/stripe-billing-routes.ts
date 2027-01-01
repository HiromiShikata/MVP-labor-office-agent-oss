import type { Context } from "hono";
import { Hono } from "hono";
import type { StripeCheckoutAttemptRepository } from "../domain/billing/stripe-checkout-attempt-repository";
import type { StripeClient } from "../domain/billing/stripe-client";
import {
  type StripeEventInput,
  type StripeSubscriptionEventApplyResult,
  stripeSubscriptionEventApply,
} from "../domain/billing/stripe-subscription-event-apply";
import type { StripeSubscriptionEventStore } from "../domain/billing/stripe-subscription-event-store";
import type { StripeWebhookEventRepository } from "../domain/billing/stripe-webhook-event-repository";
import type { StripeWebhookSignatureVerifier } from "../domain/billing/stripe-webhook-signature-verifier";
import { isTenantEntitled } from "../domain/billing/subscription";
import type { SubscriptionChangeNotifier, TenantContractRepository } from "../domain/billing/subscription-change-notifier";
import type { SubscriptionRepository } from "../domain/billing/subscription-repository";
import type { UnexpectedSubscriptionNotifier } from "../domain/billing/unexpected-subscription-notifier";
import { checkPermissionScope } from "../domain/role/check-permission-scope";
import type { PermissionScope } from "../domain/role/permission-scope";
import { isTenantAuthEnabled } from "../domain/tenant/tenant-auth-flag";
import { tenantExportDeadlineAt } from "../domain/tenant/tenant-retention";
import type { TermsConsentRepository } from "../domain/usecase/adapter-interface/repository/terms-consent-repository";
import type { TermsVersionRepository } from "../domain/usecase/adapter-interface/repository/terms-version-repository";
import type { User } from "../domain/user/user";
import { readUserSessionCookie } from "./user-session-cookie";

export type StripeBillingBindings = {
  TENANT_AUTH_ENABLED?: string;
  STRIPE_PRICE_ID?: string;
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
};
type StripeBindingName = Exclude<keyof StripeBillingBindings, "TENANT_AUTH_ENABLED">;
export type StripeBillingSession = { user: User; grantedScopes: readonly PermissionScope[] };

export type StripeBillingDeps = {
  sessionUserResolver: { resolve(token: string | null): Promise<StripeBillingSession | null> };
  subscriptionRepository: SubscriptionRepository;
  stripeClient: StripeClient;
  webhookSignatureVerifier: StripeWebhookSignatureVerifier;
  webhookEventRepository: StripeWebhookEventRepository;
  subscriptionChangeNotifier: SubscriptionChangeNotifier;
  unexpectedSubscriptionNotifier: UnexpectedSubscriptionNotifier;
  subscriptionEventStore: StripeSubscriptionEventStore;
  tenantContractRepository: TenantContractRepository;
  checkoutAttemptRepository: StripeCheckoutAttemptRepository;
  termsVersionRepository: TermsVersionRepository;
  termsConsentRepository: TermsConsentRepository;
  newId: () => string;
  clock: { nowUnixSeconds(): number };
  waitMs?: (ms: number) => Promise<void>;
};

type TermsVersionKindForConsent = "terms-of-service" | "privacy-policy";
const TERMS_KINDS_REQUIRED_FOR_CHECKOUT: readonly TermsVersionKindForConsent[] = ["terms-of-service", "privacy-policy"];

const WEBHOOK_TOLERANCE_SECONDS = 300;
const CHECKOUT_LEASE_SECONDS = 300;
const CHECKOUT_REUSE_SECONDS = 23 * 60 * 60;
const CHECKOUT_WAIT_STEPS = 50;
const CHECKOUT_WAIT_STEP_MS = 200;
const sleepMs = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const addSeconds = (iso: string, seconds: number) => new Date(Date.parse(iso) + seconds * 1000).toISOString();
const missingWebhookConfiguration = (env: StripeBillingBindings): string | null => {
  for (const name of ["STRIPE_WEBHOOK_SECRET", "STRIPE_SECRET_KEY"] as const) {
    if ((env[name] ?? "") === "") return name;
  }
  return null;
};

const errorResponse = (message: string, status: number) =>
  new Response(JSON.stringify({ error: message }), { status, headers: { "content-type": "application/json" } });
const canManageBilling = (session: StripeBillingSession) =>
  checkPermissionScope({ user: session.user, grantedScopes: session.grantedScopes, requiredScope: "subscription-and-billing" }) === "allowed";
const requireStripeBindings =
  (...names: StripeBindingName[]) =>
  async (c: Context<{ Bindings: StripeBillingBindings }>, next: () => Promise<void>) => {
    for (const name of names) {
      if ((c.env[name] ?? "") === "") return errorResponse(`stripe_configuration_missing: ${name}`, 500);
    }
    await next();
  };
const parseEvent = (payload: string): StripeEventInput | null => {
  try {
    const parsed = JSON.parse(payload) as { id?: unknown; type?: unknown };
    return typeof parsed.id === "string" && typeof parsed.type === "string" ? (parsed as StripeEventInput) : null;
  } catch {
    return null;
  }
};

export function stripeBillingRoutes(deps: StripeBillingDeps) {
  const app = new Hono<{ Bindings: StripeBillingBindings }>();
  const nowIso = () => new Date(deps.clock.nowUnixSeconds() * 1000).toISOString();
  const sessionFor = (request: Request) => deps.sessionUserResolver.resolve(readUserSessionCookie(request));
  const waitMs = deps.waitMs ?? sleepMs;
  const openCheckoutUrlAfterWait = async (tenantId: string) => {
    for (let step = 0; ; step += 1) {
      const open = await deps.checkoutAttemptRepository.findOpen({ tenantId, nowIso: nowIso() });
      if (open === null || open.checkoutUrl !== null || step >= CHECKOUT_WAIT_STEPS) return open;
      await waitMs(CHECKOUT_WAIT_STEP_MS);
    }
  };

  app.use("*", async (c, next) => {
    if (!isTenantAuthEnabled(c.env)) return errorResponse("not_found", 404);
    await next();
  });

  app.post("/api/stripe/webhook", async (c) => {
    const missing = missingWebhookConfiguration(c.env);
    if (missing !== null) return errorResponse(`stripe_configuration_missing: ${missing}`, 400);
    const payload = await c.req.text();
    const valid = await deps.webhookSignatureVerifier.verify({
      payload,
      signatureHeader: c.req.header("Stripe-Signature") ?? null,
      secret: c.env.STRIPE_WEBHOOK_SECRET ?? "",
      nowUnixSeconds: deps.clock.nowUnixSeconds(),
      toleranceSeconds: WEBHOOK_TOLERANCE_SECONDS,
    });
    if (!valid) return errorResponse("invalid_stripe_signature", 400);
    const event = parseEvent(payload);
    if (event === null) return errorResponse("invalid_stripe_event", 400);
    let result: StripeSubscriptionEventApplyResult;
    try {
      result = await stripeSubscriptionEventApply({
        event,
        subscriptionRepository: deps.subscriptionRepository,
        stripeClient: deps.stripeClient,
        processedEvents: deps.webhookEventRepository,
        eventStore: deps.subscriptionEventStore,
        notifier: deps.subscriptionChangeNotifier,
        unexpectedSubscriptionNotifier: deps.unexpectedSubscriptionNotifier,
        now: nowIso,
      });
    } catch (error) {
      console.error(error);
      return errorResponse("stripe_event_processing_failed", 500);
    }
    if (result === "in-progress") return errorResponse("stripe_event_in_progress", 409);
    return new Response(JSON.stringify({ received: true }), { status: 200, headers: { "content-type": "application/json" } });
  });

  const termsConsentMissing = async (userId: string, at: string): Promise<TermsVersionKindForConsent | null> => {
    for (const kind of TERMS_KINDS_REQUIRED_FOR_CHECKOUT) {
      const version = await deps.termsVersionRepository.findCurrent(kind, at);
      if (version === null) return kind;
      const consent = await deps.termsConsentRepository.findByUserAndVersion(userId, version.id);
      if (consent === null) return kind;
    }
    return null;
  };

  app.post("/api/billing/checkout-sessions", requireStripeBindings("STRIPE_PRICE_ID", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET"), async (c) => {
    const priceId = c.env.STRIPE_PRICE_ID ?? "";
    const session = await sessionFor(c.req.raw);
    if (session === null) return errorResponse("unauthorized", 401);
    if (!canManageBilling(session)) return errorResponse("forbidden", 403);
    const tenantId = session.user.tenantId;
    if (tenantId === null) return errorResponse("tenant_required", 403);
    const missingConsent = await termsConsentMissing(session.user.id, nowIso());
    if (missingConsent !== null) return errorResponse(`terms_consent_required:${missingConsent}`, 403);
    const current = await deps.subscriptionRepository.findByTenantId(tenantId);
    if (current !== null && isTenantEntitled(current)) return errorResponse(`subscription_already_active:${current.status}`, 409);
    const origin = new URL(c.req.url).origin;
    const now = nowIso();
    const ownAttemptId = deps.newId();
    const reserved = await deps.checkoutAttemptRepository.reserve({
      tenantId,
      attemptId: ownAttemptId,
      nowIso: now,
      leaseEndsAtIso: addSeconds(now, CHECKOUT_LEASE_SECONDS),
    });
    const open = reserved ? { attemptId: ownAttemptId, checkoutUrl: null } : await openCheckoutUrlAfterWait(tenantId);
    if (open === null || (!reserved && open.checkoutUrl === null)) return errorResponse("checkout_in_progress", 409);
    if (open.checkoutUrl !== null) return c.json({ url: open.checkoutUrl }, 200);
    try {
      const checkout = await deps.stripeClient.createCheckoutSession({
        tenantId,
        priceId,
        successUrl: `${origin}/billing/success`,
        cancelUrl: `${origin}/billing/cancel`,
        idempotencyKey: open.attemptId,
      });
      if (reserved) {
        await deps.checkoutAttemptRepository.recordUrl({
          tenantId,
          attemptId: open.attemptId,
          checkoutUrl: checkout.url,
          reuseEndsAtIso: addSeconds(nowIso(), CHECKOUT_REUSE_SECONDS),
        });
      }
      return c.json({ url: checkout.url }, 200);
    } catch (error) {
      if (reserved) await deps.checkoutAttemptRepository.release({ tenantId, attemptId: open.attemptId });
      console.error(error);
      return errorResponse("stripe_request_failed", 502);
    }
  });

  app.post("/api/billing/portal-sessions", requireStripeBindings("STRIPE_SECRET_KEY"), async (c) => {
    const session = await sessionFor(c.req.raw);
    if (session === null) return errorResponse("unauthorized", 401);
    if (!canManageBilling(session)) return errorResponse("forbidden", 403);
    const tenantId = session.user.tenantId;
    if (tenantId === null) return errorResponse("tenant_required", 403);
    const current = await deps.subscriptionRepository.findByTenantId(tenantId);
    if (current === null) return errorResponse("subscription_not_found", 409);
    const origin = new URL(c.req.url).origin;
    try {
      const portal = await deps.stripeClient.createBillingPortalSession({ stripeCustomerId: current.stripeCustomerId, returnUrl: `${origin}/billing` });
      return c.json({ url: portal.url }, 200);
    } catch (error) {
      console.error(error);
      return errorResponse("stripe_request_failed", 502);
    }
  });

  app.get("/api/billing/subscription", async (c) => {
    const session = await sessionFor(c.req.raw);
    if (session === null) return errorResponse("unauthorized", 401);
    const current = await deps.subscriptionRepository.findByTenantId(session.user.tenantId);
    const contractEndedAt = session.user.tenantId === null ? null : await deps.tenantContractRepository.findContractEndedAt(session.user.tenantId);
    return c.json({
      status: current?.status ?? null,
      currentPeriodEnd: current?.currentPeriodEnd ?? null,
      cancelAtPeriodEnd: current?.cancelAtPeriodEnd ?? false,
      contractEndedAt,
      exportDeadlineAt: contractEndedAt === null ? null : tenantExportDeadlineAt(contractEndedAt),
    });
  });

  return app;
}
