import { describe, expect, it } from "vitest";
import { D1WebhookAuditEventRepository } from "./D1WebhookAuditEventRepository";
import { createMigratedSqliteDatabase, sqliteAsD1, tenantOwnerSeedSql } from "./test-sqlite-d1";

const seedSql = `${tenantOwnerSeedSql}INSERT INTO tenants(id,name,created_at) VALUES ('tenant-without-owner','No Owner','2026-01-01T00:00:00.000Z');`;
const change = (tenantId: string) => ({
  tenantId,
  action: "stripe.subscription.started",
  targetPath: "/api/stripe/webhook",
  status: 200,
  occurredAt: "2026-12-28T00:00:00.000Z",
});

describe("D1WebhookAuditEventRepository", () => {
  it.each([
    { name: "records the tenant Owner as the actor", tenantId: "tenant-a", expectedActor: "owner-a", expectedError: null },
    {
      name: "refuses a tenant with no Owner instead of writing an unattributed row",
      tenantId: "tenant-without-owner",
      expectedActor: null,
      expectedError: "has no Owner",
    },
  ])("$name", async ({ tenantId, expectedActor, expectedError }) => {
    const database = createMigratedSqliteDatabase(seedSql);
    const repository = new D1WebhookAuditEventRepository(sqliteAsD1(database), () => "audit-1");
    const attempt = repository.save(change(tenantId));
    if (expectedError !== null) {
      await expect(attempt).rejects.toThrow(expectedError);
      expect(database.prepare("SELECT COUNT(*) AS count FROM audit_events").get()).toEqual({ count: 0 });
      return;
    }
    await attempt;
    expect(database.prepare("SELECT id,tenant_id,actor_user_id,action,target_path,status FROM audit_events").all()).toEqual([
      {
        id: "audit-1",
        tenant_id: tenantId,
        actor_user_id: expectedActor,
        action: "stripe.subscription.started",
        target_path: "/api/stripe/webhook",
        status: 200,
      },
    ]);
  });
});
