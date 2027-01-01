import type { StripeClient, StripeSubscriptionSnapshot } from "../../domain/billing/stripe-client";
import type { SubscriptionStatus } from "../../domain/billing/subscription";
import { SUBSCRIPTION_STATUSES } from "../../domain/billing/subscription";

export const STRIPE_API_VERSION = "2026-12-16.endive";
const STRIPE_API_BASE_URL = "https://api.stripe.com/v1";

export class StripeApiError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "StripeApiError";
  }
}

type FetchFunction = (input: string, init?: RequestInit) => Promise<Response>;
type StripeSubscriptionResponse = {
  id?: unknown;
  customer?: unknown;
  status?: unknown;
  cancel_at_period_end?: unknown;
  metadata?: { tenant_id?: unknown };
  items?: { data?: Array<{ current_period_start?: unknown; current_period_end?: unknown }> };
};

const isSubscriptionStatus = (value: unknown): value is SubscriptionStatus =>
  typeof value === "string" && (SUBSCRIPTION_STATUSES as readonly string[]).includes(value);
const unixSecondsToIso = (value: unknown, field: string) => {
  if (typeof value !== "number" || !Number.isFinite(value)) throw new StripeApiError(`Stripe subscription response has no ${field}`);
  return new Date(value * 1000).toISOString();
};
const formBody = (entries: Array<[string, string]>) => new URLSearchParams(entries);

export class FetchStripeClient implements StripeClient {
  constructor(private readonly options: { secretKey: string; fetchImpl?: FetchFunction }) {}

  async createCheckoutSession(input: {
    tenantId: string;
    priceId: string;
    successUrl: string;
    cancelUrl: string;
    idempotencyKey: string;
  }): Promise<{ url: string }> {
    const body = await this.request(
      "POST",
      "/checkout/sessions",
      formBody([
        ["mode", "subscription"],
        ["payment_method_types[0]", "card"],
        ["line_items[0][price]", input.priceId],
        ["line_items[0][quantity]", "1"],
        ["client_reference_id", input.tenantId],
        ["subscription_data[metadata][tenant_id]", input.tenantId],
        ["success_url", input.successUrl],
        ["cancel_url", input.cancelUrl],
      ]),
      { "Idempotency-Key": input.idempotencyKey },
    );
    return { url: this.readUrl(body) };
  }

  async createBillingPortalSession(input: { stripeCustomerId: string; returnUrl: string }): Promise<{ url: string }> {
    const body = await this.post("/billing_portal/sessions", [
      ["customer", input.stripeCustomerId],
      ["return_url", input.returnUrl],
    ]);
    return { url: this.readUrl(body) };
  }

  async retrieveSubscription(subscriptionId: string): Promise<StripeSubscriptionSnapshot> {
    const body = (await this.request("GET", `/subscriptions/${encodeURIComponent(subscriptionId)}`)) as StripeSubscriptionResponse;
    const item = body.items?.data?.[0];
    if (typeof body.id !== "string" || typeof body.customer !== "string" || !isSubscriptionStatus(body.status) || item === undefined) {
      throw new StripeApiError("Stripe subscription response is missing required fields");
    }
    return {
      id: body.id,
      customerId: body.customer,
      status: body.status,
      tenantId: typeof body.metadata?.tenant_id === "string" ? body.metadata.tenant_id : null,
      currentPeriodStart: unixSecondsToIso(item.current_period_start, "current_period_start"),
      currentPeriodEnd: unixSecondsToIso(item.current_period_end, "current_period_end"),
      cancelAtPeriodEnd: body.cancel_at_period_end === true,
    };
  }

  private async post(path: string, entries: Array<[string, string]>): Promise<unknown> {
    return this.request("POST", path, formBody(entries));
  }

  private readUrl(body: unknown): string {
    const url = (body as { url?: unknown }).url;
    if (typeof url !== "string") throw new StripeApiError("Stripe session response has no url");
    return url;
  }

  private async request(method: "GET" | "POST", path: string, body?: URLSearchParams, extraHeaders: Record<string, string> = {}): Promise<unknown> {
    const fetchFunction: FetchFunction = this.options.fetchImpl ?? ((input, init) => globalThis.fetch(input, init));
    let response: Response;
    try {
      response = await fetchFunction(`${STRIPE_API_BASE_URL}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${this.options.secretKey}`,
          "Content-Type": "application/x-www-form-urlencoded",
          "Stripe-Version": STRIPE_API_VERSION,
          ...extraHeaders,
        },
        body,
      });
    } catch {
      throw new StripeApiError(`Stripe API ${method} ${path} failed: communication error`);
    }
    if (!response.ok) throw new StripeApiError(`Stripe API ${method} ${path} failed with HTTP ${response.status}`);
    return response.json();
  }
}
