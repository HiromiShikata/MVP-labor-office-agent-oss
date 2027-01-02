import { describe, expect, it } from "vitest";
import { D1StripeCheckoutAttemptRepository } from "./D1StripeCheckoutAttemptRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

const reserve = (attemptId: string, nowIso: string) => ({
  tenantId: "tenant-a",
  attemptId,
  nowIso,
  leaseEndsAtIso: "2026-12-29T00:05:00.000Z",
});

describe("D1StripeCheckoutAttemptRepository", () => {
  it("gives the open attempt to exactly one of two simultaneous reservations", async () => {
    const repository = new D1StripeCheckoutAttemptRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    const results = await Promise.all([
      repository.reserve(reserve("attempt-1", "2026-12-29T00:00:00.000Z")),
      repository.reserve(reserve("attempt-2", "2026-12-29T00:00:00.000Z")),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await repository.findOpen({ tenantId: "tenant-a", nowIso: "2026-12-29T00:00:01.000Z" })).toMatchObject({ checkoutUrl: null });
  });

  it("returns the recorded URL to a later start and frees the attempt after release", async () => {
    const repository = new D1StripeCheckoutAttemptRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    expect(await repository.reserve(reserve("attempt-1", "2026-12-29T00:00:00.000Z"))).toBe(true);
    await repository.recordUrl({
      tenantId: "tenant-a",
      attemptId: "attempt-1",
      checkoutUrl: "https://checkout.example/1",
      reuseEndsAtIso: "2026-12-30T00:00:00.000Z",
    });
    expect(await repository.findOpen({ tenantId: "tenant-a", nowIso: "2026-12-29T01:00:00.000Z" })).toEqual({
      attemptId: "attempt-1",
      checkoutUrl: "https://checkout.example/1",
    });
    expect(await repository.reserve(reserve("attempt-2", "2026-12-29T01:00:00.000Z"))).toBe(false);
  });

  it("lets a new attempt start after the open lease has passed", async () => {
    const repository = new D1StripeCheckoutAttemptRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    expect(await repository.reserve(reserve("attempt-1", "2026-12-29T00:00:00.000Z"))).toBe(true);
    expect(await repository.reserve(reserve("attempt-2", "2026-12-29T00:06:00.000Z"))).toBe(true);
  });

  it("releases only an attempt that has no URL yet", async () => {
    const repository = new D1StripeCheckoutAttemptRepository(sqliteAsD1(createMigratedSqliteDatabase()));
    await repository.reserve(reserve("attempt-1", "2026-12-29T00:00:00.000Z"));
    await repository.recordUrl({
      tenantId: "tenant-a",
      attemptId: "attempt-1",
      checkoutUrl: "https://checkout.example/1",
      reuseEndsAtIso: "2026-12-30T00:00:00.000Z",
    });
    await repository.release({ tenantId: "tenant-a", attemptId: "attempt-1" });
    expect(await repository.findOpen({ tenantId: "tenant-a", nowIso: "2026-12-29T01:00:00.000Z" })).not.toBeNull();
  });
});
