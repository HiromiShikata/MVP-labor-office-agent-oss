import { describe, expect, it } from "vitest";
import type { StripeSubscriptionEventCommit } from "../../domain/billing/stripe-subscription-event-store";
import { D1StripeSubscriptionEventStore } from "./D1StripeSubscriptionEventStore";
import { D1StripeWebhookEventRepository } from "./D1StripeWebhookEventRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

const subscription = {
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status: "active" as const,
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  updatedAt: "2026-12-29T00:00:00.000Z",
};
const commit = (overrides: Partial<StripeSubscriptionEventCommit> = {}): StripeSubscriptionEventCommit => ({
  eventId: "evt_a",
  eventType: "checkout.session.completed",
  processedAt: "2026-12-29T00:00:00.000Z",
  tenantId: "tenant-a",
  subscription,
  audit: null,
  pendingNotification: { kind: "started", tenantId: "tenant-a" },
  contractEnd: null,
  ...overrides,
});
const count = (database: ReturnType<typeof createMigratedSqliteDatabase>, sql: string) => (database.prepare(sql).get() as { n: number }).n;
const insertCheckoutAttempt = (database: ReturnType<typeof createMigratedSqliteDatabase>) =>
  database.exec(
    "INSERT INTO stripe_checkout_attempts(tenant_id,attempt_id,checkout_url,expires_at) VALUES('tenant-a','attempt-old','https://checkout.example/old','2027-01-01T00:00:00.000Z')",
  );

describe("D1StripeSubscriptionEventStore Checkout attempts", () => {
  it("removes the tenant's Checkout attempts in the same batch that saves a contract change", async () => {
    const database = createMigratedSqliteDatabase();
    insertCheckoutAttempt(database);
    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(commit());
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_checkout_attempts WHERE tenant_id='tenant-a'")).toBe(0);
    expect(count(database, "SELECT COUNT(*) AS n FROM tenant_subscriptions")).toBe(1);
  });

  it("keeps the tenant's Checkout attempts when the batch saves no contract", async () => {
    const database = createMigratedSqliteDatabase();
    insertCheckoutAttempt(database);
    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(
      commit({ tenantId: null, subscription: null, pendingNotification: null }),
    );
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_checkout_attempts WHERE tenant_id='tenant-a'")).toBe(1);
  });
});

describe("D1StripeWebhookEventRepository pending notification", () => {
  it("reports the change notification saved with a processed event until it is marked as sent", async () => {
    const database = createMigratedSqliteDatabase();
    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(commit());
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(database));
    await expect(repository.findPendingNotification("evt_a")).resolves.toEqual({ kind: "started", tenantId: "tenant-a" });
    await repository.markNotified("evt_a");
    await expect(repository.findPendingNotification("evt_a")).resolves.toBeNull();
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_webhook_events WHERE event_id='evt_a' AND processed_at IS NOT NULL")).toBe(1);
  });
});
