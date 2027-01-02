import { describe, expect, it } from "vitest";
import { D1StripeWebhookEventRepository } from "./D1StripeWebhookEventRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

const claim = (claimedAt: string, staleClaimBeforeIso: string) => ({ eventType: "invoice.paid", claimedAt, staleClaimBeforeIso });

describe("D1StripeWebhookEventRepository", () => {
  it("lets exactly one of two simultaneous claims of the same event win and reports the other as in progress", async () => {
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    const results = await Promise.all([
      repository.claim("evt_a", claim("2026-12-29T00:00:00.000Z", "2026-12-28T23:55:00.000Z")),
      repository.claim("evt_a", claim("2026-12-29T00:00:00.000Z", "2026-12-28T23:55:00.000Z")),
    ]);
    expect(results.filter((result) => result === "claimed")).toHaveLength(1);
    expect(results.filter((result) => result === "in-progress")).toHaveLength(1);
  });

  it("lets a claim succeed again after the holder releases it", async () => {
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    expect(await repository.claim("evt_b", claim("2026-12-29T00:00:00.000Z", "2026-12-28T23:55:00.000Z"))).toBe("claimed");
    await repository.release("evt_b", "2026-12-29T00:00:00.000Z");
    expect(await repository.claim("evt_b", claim("2026-12-29T00:01:00.000Z", "2026-12-28T23:56:00.000Z"))).toBe("claimed");
  });

  it("does not let the holder of an older claim release a claim taken over after the lease", async () => {
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    expect(await repository.claim("evt_e", claim("2026-12-29T00:00:00.000Z", "2026-12-28T23:55:00.000Z"))).toBe("claimed");
    expect(await repository.claim("evt_e", claim("2026-12-29T01:00:00.000Z", "2026-12-29T00:55:00.000Z"))).toBe("claimed");
    await repository.release("evt_e", "2026-12-29T00:00:00.000Z");
    expect(await repository.claim("evt_e", claim("2026-12-29T01:01:00.000Z", "2026-12-29T00:56:00.000Z"))).toBe("in-progress");
  });

  it("takes over a claim that has been held longer than the lease", async () => {
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    expect(await repository.claim("evt_c", claim("2026-12-29T00:00:00.000Z", "2026-12-28T23:55:00.000Z"))).toBe("claimed");
    expect(await repository.claim("evt_c", claim("2026-12-29T01:00:00.000Z", "2026-12-29T00:55:00.000Z"))).toBe("claimed");
  });

  it("reports an event whose processing is recorded as processed", async () => {
    const database = createMigratedSqliteDatabase();
    const repository = new D1StripeWebhookEventRepository(sqliteAsD1(database));
    database
      .prepare(
        "INSERT INTO stripe_webhook_events(event_id,tenant_id,event_type,claimed_at,processed_at) VALUES('evt_d','tenant-a','invoice.paid','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')",
      )
      .run();
    expect(await repository.claim("evt_d", claim("2027-01-01T00:00:00.000Z", "2026-12-31T23:55:00.000Z"))).toBe("processed");
  });
});
