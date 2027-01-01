import { describe, expect, it } from "vitest";
import type { Subscription } from "../../domain/billing/subscription";
import { D1SubscriptionRepository } from "./D1SubscriptionRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

const savedSubscription: Subscription = {
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status: "past_due",
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: true,
  updatedAt: "2026-12-28T00:00:00.000Z",
};

describe("D1SubscriptionRepository", () => {
  it("returns absent subscriptions as null and round-trips saved period and cancellation fields", async () => {
    const database = createMigratedSqliteDatabase();
    const repository = new D1SubscriptionRepository(sqliteAsD1(database));

    const cases = [
      { save: false, expected: null },
      { save: true, expected: savedSubscription },
    ] as const;
    for (const { save, expected } of cases) {
      if (save) await repository.save(savedSubscription);

      await expect(repository.findByTenantId("tenant-a")).resolves.toEqual(expected);
    }
    database.close();
  }, 15_000);
});

describe("D1SubscriptionRepository snapshot order", () => {
  it("keeps the snapshot read latest when an older snapshot is saved after it", async () => {
    const database = createMigratedSqliteDatabase();
    const repository = new D1SubscriptionRepository(sqliteAsD1(database));
    const newer = { ...savedSubscription, status: "canceled" as const, updatedAt: "2026-12-29T00:00:00.000Z" };
    const older = { ...savedSubscription, status: "active" as const, updatedAt: "2026-12-28T00:00:00.000Z" };
    await repository.save(newer);
    await repository.save(older);

    await expect(repository.findByTenantId("tenant-a")).resolves.toEqual(newer);
    database.close();
  }, 15_000);
});
