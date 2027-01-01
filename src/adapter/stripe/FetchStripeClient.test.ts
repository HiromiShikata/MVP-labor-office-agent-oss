import { describe, expect, it } from "vitest";
import { FetchStripeClient, StripeApiError } from "./FetchStripeClient";

const secretKey = "sk_test_private_key";
const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const requestLog = () => {
  const requests: Array<{ url: string; init?: RequestInit }> = [];
  const fetchImpl = async (input: RequestInfo | URL, init?: RequestInit) => {
    requests.push({ url: String(input), init });
    return response({ id: "cs_123", url: "https://checkout.example/session" });
  };
  return { requests, fetchImpl };
};

describe("FetchStripeClient", () => {
  it("builds a subscription Checkout request from the tenant and environment price", async () => {
    const { requests, fetchImpl } = requestLog();
    await new FetchStripeClient({ secretKey, fetchImpl }).createCheckoutSession({
      tenantId: "tenant-a",
      priceId: "price_a",
      successUrl: "https://app.example/success",
      cancelUrl: "https://app.example/cancel",
      idempotencyKey: "attempt-1",
    });
    const request = requests[0];
    expect(request.url).toBe("https://api.stripe.com/v1/checkout/sessions");
    expect(request.init?.method).toBe("POST");
    expect(request.init?.headers).toEqual({
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": "2026-12-16.endive",
      "Idempotency-Key": "attempt-1",
    });
    expect(new URLSearchParams(String(request.init?.body))).toEqual(
      new URLSearchParams({
        mode: "subscription",
        "payment_method_types[0]": "card",
        "line_items[0][price]": "price_a",
        "line_items[0][quantity]": "1",
        client_reference_id: "tenant-a",
        "subscription_data[metadata][tenant_id]": "tenant-a",
        success_url: "https://app.example/success",
        cancel_url: "https://app.example/cancel",
      }),
    );
  });

  it("builds a customer portal request", async () => {
    const { requests, fetchImpl } = requestLog();
    await new FetchStripeClient({ secretKey, fetchImpl }).createBillingPortalSession({ stripeCustomerId: "cus_a", returnUrl: "https://app.example/billing" });
    expect(requests[0].url).toBe("https://api.stripe.com/v1/billing_portal/sessions");
    expect(new URLSearchParams(String(requests[0].init?.body))).toEqual(new URLSearchParams({ customer: "cus_a", return_url: "https://app.example/billing" }));
  });

  it("reads the subscription period from the first item", async () => {
    const fetchImpl = async () =>
      response({
        id: "sub_a",
        customer: "cus_a",
        status: "active",
        metadata: { tenant_id: "tenant-a" },
        cancel_at_period_end: true,
        items: { data: [{ current_period_start: 1_799_000_000, current_period_end: 1_799_086_400 }] },
      });
    await expect(new FetchStripeClient({ secretKey, fetchImpl }).retrieveSubscription("sub_a")).resolves.toMatchObject({
      currentPeriodEnd: expect.any(String),
      cancelAtPeriodEnd: true,
    });
  });

  it.each([[400], [500]])("maps HTTP %s to StripeApiError without exposing the secret", async (status) => {
    const fetchImpl = async () => response({ error: { message: "private response" } }, status);
    await expect(new FetchStripeClient({ secretKey, fetchImpl }).retrieveSubscription("sub_a")).rejects.toBeInstanceOf(StripeApiError);
    await expect(new FetchStripeClient({ secretKey, fetchImpl }).retrieveSubscription("sub_a")).rejects.not.toThrow(secretKey);
  });

  it("maps a communication failure to StripeApiError without exposing the secret", async () => {
    const fetchImpl = async () => {
      throw new Error("network failed");
    };
    await expect(new FetchStripeClient({ secretKey, fetchImpl }).retrieveSubscription("sub_a")).rejects.toBeInstanceOf(StripeApiError);
    await expect(new FetchStripeClient({ secretKey, fetchImpl }).retrieveSubscription("sub_a")).rejects.not.toThrow(secretKey);
  });
});
