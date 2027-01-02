import { describe, expect, it } from "vitest";
import type { StripeSubscriptionEventCommit } from "../../domain/billing/stripe-subscription-event-store";
import { D1StripeSubscriptionEventStore } from "./D1StripeSubscriptionEventStore";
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
  audit: {
    tenantId: "tenant-a",
    action: "stripe.subscription.started",
    targetPath: "/api/stripe/webhook",
    status: 200,
    occurredAt: "2026-12-29T00:00:00.000Z",
  },
  pendingNotification: { kind: "started", tenantId: "tenant-a" },
  contractEnd: null,
  ...overrides,
});
const count = (database: ReturnType<typeof createMigratedSqliteDatabase>, sql: string) => (database.prepare(sql).get() as { n: number }).n;

describe("D1StripeSubscriptionEventStore", () => {
  it("saves the subscription, the audit event and the processed record together", async () => {
    const database = createMigratedSqliteDatabase();
    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(commit());
    expect(count(database, "SELECT COUNT(*) AS n FROM tenant_subscriptions")).toBe(1);
    expect(count(database, "SELECT COUNT(*) AS n FROM audit_events WHERE action='stripe.subscription.started'")).toBe(1);
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_webhook_events WHERE event_id='evt_a' AND processed_at IS NOT NULL")).toBe(1);
  });

  it("writes none of the three when the audit event cannot be attributed to an Owner", async () => {
    const database = createMigratedSqliteDatabase();
    database.exec("DELETE FROM users WHERE tenant_id='tenant-a'");
    const store = new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1");
    await expect(store.commit(commit())).rejects.toThrow("has no Owner");
    expect(count(database, "SELECT COUNT(*) AS n FROM tenant_subscriptions")).toBe(0);
    expect(count(database, "SELECT COUNT(*) AS n FROM audit_events")).toBe(0);
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_webhook_events")).toBe(0);
  });

  it("writes no audit event and no subscription for an event that refers to no subscription", async () => {
    const database = createMigratedSqliteDatabase();
    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(commit({ tenantId: null, subscription: null, audit: null }));
    expect(count(database, "SELECT COUNT(*) AS n FROM tenant_subscriptions")).toBe(0);
    expect(count(database, "SELECT COUNT(*) AS n FROM stripe_webhook_events WHERE event_id='evt_a'")).toBe(1);
  });
});
