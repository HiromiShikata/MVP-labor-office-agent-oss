import { describe, expect, it } from "vitest";
import { FetchStripeClient, StripeApiError } from "./FetchStripeClient";

const secretKey = "sk_test_private_key";
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const client = (fetchImpl: () => Promise<Response>) => new FetchStripeClient({ secretKey, fetchImpl: fetchImpl as never });

describe("FetchStripeClient error paths", () => {
  it.each([
    [
      "checkout session without a url",
      () =>
        client(async () => json({ id: "cs_1" })).createCheckoutSession({
          tenantId: "tenant-a",
          priceId: "price_a",
          successUrl: "https://a.example/s",
          cancelUrl: "https://a.example/c",
          idempotencyKey: "attempt-1",
        }),
    ],
    [
      "portal session without a url",
      () => client(async () => json({})).createBillingPortalSession({ stripeCustomerId: "cus_a", returnUrl: "https://a.example/b" }),
    ],
    [
      "subscription without items",
      () => client(async () => json({ id: "sub_a", customer: "cus_a", status: "active", items: { data: [] } })).retrieveSubscription("sub_a"),
    ],
    [
      "subscription with an unknown status",
      () =>
        client(async () =>
          json({ id: "sub_a", customer: "cus_a", status: "weird", items: { data: [{ current_period_start: 1, current_period_end: 2 }] } }),
        ).retrieveSubscription("sub_a"),
    ],
    [
      "checkout communication failure",
      () =>
        client(async () => {
          throw new Error(`connect to ${secretKey} failed`);
        }).createCheckoutSession({
          tenantId: "tenant-a",
          priceId: "price_a",
          successUrl: "https://a.example/s",
          cancelUrl: "https://a.example/c",
          idempotencyKey: "attempt-1",
        }),
    ],
  ])("maps the %s to StripeApiError without the secret", async (_label, call) => {
    const attempt = call();
    await expect(attempt).rejects.toBeInstanceOf(StripeApiError);
    await expect(attempt).rejects.not.toThrow(secretKey);
  });
});
