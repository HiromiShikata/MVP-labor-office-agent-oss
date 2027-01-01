import { describe, expect, it } from "vitest";
import { D1TenantContractRepository } from "./D1TenantContractRepository";
import { createMigratedSqliteDatabase, sqliteAsD1 } from "./test-sqlite-d1";

type Step = ["markEnded", string] | ["clearEnded"];

describe("D1TenantContractRepository", () => {
  it.each([
    {
      name: "keeps the first end time when the end is notified again",
      steps: [
        ["markEnded", "2026-12-01T00:00:00.000Z"],
        ["markEnded", "2026-12-20T00:00:00.000Z"],
      ] as Step[],
      expected: "2026-12-01T00:00:00.000Z",
    },
    {
      name: "clears the end time when the tenant subscribes again",
      steps: [["markEnded", "2026-12-01T00:00:00.000Z"], ["clearEnded"]] as Step[],
      expected: null,
    },
  ])("$name", async ({ steps, expected }) => {
    const database = createMigratedSqliteDatabase();
    const repository = new D1TenantContractRepository(sqliteAsD1(database));
    for (const step of steps) {
      if (step[0] === "markEnded") await repository.markEnded("tenant-a", step[1]);
      else await repository.clearEnded("tenant-a");
    }
    expect(
      (database.prepare("SELECT contract_ended_at FROM tenants WHERE id='tenant-a'").get() as { contract_ended_at: string | null }).contract_ended_at,
    ).toBe(expected);
  });
});
