import { describe, expect, it } from "vitest";
import { D1TenantContractRepository } from "./D1TenantContractRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

describe("D1TenantContractRepository", () => {
  it.each([
    { name: "returns the stored contract end", storedEnd: "2026-12-01T00:00:00.000Z", expected: "2026-12-01T00:00:00.000Z" },
    { name: "returns null when no contract end is stored", storedEnd: null, expected: null },
  ])("$name", async ({ storedEnd, expected }) => {
    const database = createMigratedSqliteDatabase();
    database.prepare("UPDATE tenants SET contract_ended_at=? WHERE id=?").run(storedEnd, "tenant-a");
    const repository = new D1TenantContractRepository(sqliteAsD1(database));

    expect(await repository.findContractEndedAt("tenant-a")).toBe(expected);
  });
});
