import { describe, expect, it } from "vitest";
import { D1TenantDataRepository } from "./D1TenantDataRepository";
import { createMigratedSqliteDatabase, sqliteAsD1, tenantOwnerSeedSql } from "./test-sqlite-d1";

const subscriptionAndEventSeedSql = `
  INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES
    ('tenant-a','cus_a','sub_a','canceled','2026-11-01T00:00:00.000Z','2026-12-01T00:00:00.000Z',0,'2026-12-01T00:00:00.000Z'),
    ('tenant-b','cus_b','sub_b','active','2026-11-01T00:00:00.000Z','2026-12-01T00:00:00.000Z',0,'2026-12-01T00:00:00.000Z');
  INSERT INTO stripe_webhook_events(event_id,tenant_id,event_type,claimed_at,processed_at) VALUES
    ('evt_a1','tenant-a','customer.subscription.deleted','2026-12-01T00:00:00.000Z','2026-12-01T00:00:00.000Z'),
    ('evt_a2','tenant-a','invoice.paid','2026-11-01T00:00:00.000Z','2026-11-01T00:00:00.000Z'),
    ('evt_b1','tenant-b','invoice.paid','2026-11-01T00:00:00.000Z','2026-11-01T00:00:00.000Z');
  INSERT INTO stripe_checkout_attempts(tenant_id,attempt_id,checkout_url,expires_at) VALUES
    ('tenant-a','attempt-a','https://checkout.example/a','2027-01-01T00:00:00.000Z'),
    ('tenant-b','attempt-b',NULL,'2027-01-01T00:00:00.000Z');
`;

describe("D1TenantDataRepository deleteTenantData with Stripe rows", () => {
  it.each([
    ["tenant_subscriptions", "SELECT COUNT(*) AS count FROM tenant_subscriptions WHERE tenant_id=?", 1],
    ["stripe_webhook_events", "SELECT COUNT(*) AS count FROM stripe_webhook_events WHERE tenant_id=?", 2],
    ["stripe_checkout_attempts", "SELECT COUNT(*) AS count FROM stripe_checkout_attempts WHERE tenant_id=?", 1],
  ])("deletes the deleted tenant's %s rows and keeps other tenants' rows", async (_table, countSql, expectedRemaining) => {
    const database = createMigratedSqliteDatabase(tenantOwnerSeedSql + subscriptionAndEventSeedSql);
    const db = sqliteAsD1(database);
    const count = (tenantId: string) => db.prepare(countSql).bind(tenantId).first<{ count: number }>() as Promise<{ count: number } | null>;
    expect(await count("tenant-a")).toEqual({ count: expectedRemaining });
    await new D1TenantDataRepository(db).deleteTenantData("tenant-a");
    expect(await count("tenant-a")).toEqual({ count: 0 });
    expect(await count("tenant-b")).toEqual({ count: 1 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM tenants WHERE id='tenant-a'").get()).toEqual({ count: 0 });
  });
});
