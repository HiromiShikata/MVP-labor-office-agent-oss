import { describe, expect, it } from "vitest";
import type { TenantContract } from "../tenant/tenant-retention";
import type { TenantDataRepository } from "./adapter-interface/repository/tenant-data-repository";
import { sweepDeletableTenantData } from "./tenant-data-deletion-sweep";

const contract = (id: string, contractEndedAt: string | null): TenantContract => ({ id, name: id, createdAt: "2026-01-01T00:00:00.000Z", contractEndedAt });
const fakeRepository = (contracts: TenantContract[], failure?: string) => {
  const deletedTenantIds: string[] = [];
  const repository: TenantDataRepository = {
    findTenantContract: async (tenantId) => contracts.find((item) => item.id === tenantId) ?? null,
    listTenantIdsWithContractEnded: async () => contracts.map(({ id }) => id),
    exportTenantData: async () => ({ exportedAt: "2026-01-01T00:00:00.000Z", tenant: contracts[0], tables: {} }),
    deleteTenantData: async (tenantId) => {
      if (tenantId === failure) throw new Error(`delete failed: ${tenantId}`);
      deletedTenantIds.push(tenantId);
    },
  };
  return { repository, deletedTenantIds };
};

describe("sweepDeletableTenantData", () => {
  it("does not call the repository while disabled", async () => {
    let calls = 0;
    const repository = {
      findTenantContract: async () => {
        calls += 1;
        return null;
      },
      listTenantIdsWithContractEnded: async () => {
        calls += 1;
        return [];
      },
      exportTenantData: async () => {
        calls += 1;
        return {} as never;
      },
      deleteTenantData: async () => {
        calls += 1;
      },
    } as TenantDataRepository;
    await expect(sweepDeletableTenantData({ now: "2026-12-27T00:00:00.000Z", enabled: false }, { tenantDataRepository: repository })).resolves.toEqual({
      deletedTenantIds: [],
    });
    expect(calls).toBe(0);
  });

  it("deletes only tenants at the deletion boundary", async () => {
    const fake = fakeRepository([contract("tenant-due", "2026-01-01T00:00:00.000Z"), contract("tenant-available", "2026-04-01T00:00:00.000Z")]);
    await expect(sweepDeletableTenantData({ now: "2026-04-01T00:00:00.000Z", enabled: true }, { tenantDataRepository: fake.repository })).resolves.toEqual({
      deletedTenantIds: ["tenant-due"],
    });
  });

  it("continues after a deletion failure and rejects with all failures", async () => {
    const fake = fakeRepository([contract("tenant-failing", "2026-01-01T00:00:00.000Z"), contract("tenant-due", "2026-01-01T00:00:00.000Z")], "tenant-failing");
    const outcome = sweepDeletableTenantData({ now: "2026-04-01T00:00:00.000Z", enabled: true }, { tenantDataRepository: fake.repository });
    await expect(outcome).rejects.toBeInstanceOf(AggregateError);
    await expect(outcome).rejects.toSatisfy((error: AggregateError) => error.errors.some((item) => String(item).includes("tenant-failing")));
    expect(fake.deletedTenantIds).toEqual(["tenant-due"]);
  });
});
