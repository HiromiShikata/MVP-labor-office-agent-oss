import { describe, expect, it } from "vitest";
import type { StripeSubscriptionEventCommit } from "../../domain/billing/stripe-subscription-event-store";
import { D1StripeSubscriptionEventStore } from "./D1StripeSubscriptionEventStore";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

type ContractEnd = { tenantId: string; endedAt: string | null } | null;
type CommitWithContractEnd = StripeSubscriptionEventCommit & { contractEnd: ContractEnd };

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

const commit = (contractEnd: ContractEnd): CommitWithContractEnd => ({
  eventId: "evt_a",
  eventType: "customer.subscription.updated",
  processedAt: "2026-12-29T00:00:00.000Z",
  tenantId: "tenant-a",
  subscription,
  audit: {
    tenantId: "tenant-a",
    action: "stripe.subscription.ended",
    targetPath: "/api/stripe/webhook",
    status: 200,
    occurredAt: "2026-12-29T00:00:00.000Z",
  },
  pendingNotification: { kind: "ended", tenantId: "tenant-a" },
  contractEnd,
});

const contractEndedAt = (database: ReturnType<typeof createMigratedSqliteDatabase>) =>
  (database.prepare("SELECT contract_ended_at FROM tenants WHERE id='tenant-a'").get() as { contract_ended_at: string | null }).contract_ended_at;

describe("D1StripeSubscriptionEventStore contract end", () => {
  it("writes a contract end in the same batch as the subscription", async () => {
    const database = createMigratedSqliteDatabase();

    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(
      commit({ tenantId: "tenant-a", endedAt: "2026-12-29T00:00:00.000Z" }),
    );

    expect(contractEndedAt(database)).toBe("2026-12-29T00:00:00.000Z");
    expect(database.prepare("SELECT COUNT(*) AS n FROM tenant_subscriptions WHERE tenant_id='tenant-a'").get()).toEqual({ n: 1 });
  });

  it("clears a contract end in the same batch as the subscription", async () => {
    const database = createMigratedSqliteDatabase();
    database.prepare("UPDATE tenants SET contract_ended_at=? WHERE id=?").run("2026-12-28T00:00:00.000Z", "tenant-a");

    await new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => "audit-1").commit(commit({ tenantId: "tenant-a", endedAt: null }));

    expect(contractEndedAt(database)).toBeNull();
  });

  it("keeps the first end time when the end is written again", async () => {
    const database = createMigratedSqliteDatabase();
    let auditNumber = 0;
    const store = new D1StripeSubscriptionEventStore(sqliteAsD1(database), () => `audit-${++auditNumber}`);

    await store.commit(commit({ tenantId: "tenant-a", endedAt: "2026-12-01T00:00:00.000Z" }));
    await store.commit(commit({ tenantId: "tenant-a", endedAt: "2026-12-20T00:00:00.000Z" }));

    expect(contractEndedAt(database)).toBe("2026-12-01T00:00:00.000Z");
  });

  it("rolls back the contract end when a batch statement fails", async () => {
    const database = createMigratedSqliteDatabase();
    database.prepare("UPDATE tenants SET contract_ended_at=? WHERE id=?").run("2026-12-28T00:00:00.000Z", "tenant-a");
    const base = sqliteAsD1(database);
    const failingDatabase = {
      ...base,
      async batch(statements: Array<{ run(): Promise<unknown> }>) {
        database.exec("BEGIN");
        try {
          await statements[0].run();
          throw new Error("batch failed");
        } catch (error) {
          database.exec("ROLLBACK");
          throw error;
        }
      },
    } as unknown as D1Database;

    await expect(
      new D1StripeSubscriptionEventStore(failingDatabase, () => "audit-1").commit(commit({ tenantId: "tenant-a", endedAt: "2026-12-29T00:00:00.000Z" })),
    ).rejects.toThrow("batch failed");
    expect(contractEndedAt(database)).toBe("2026-12-28T00:00:00.000Z");
  });
});
