import { describe, expect, it } from "vitest";
import type { TenantContract } from "../tenant/tenant-retention";
import type { TenantDataExport, TenantDataRepository } from "./adapter-interface/repository/tenant-data-repository";
import { exportTenantDataForRetention } from "./tenant-data-export";

const tenant: TenantContract = { id: "tenant-a", name: "Tenant A", createdAt: "2026-01-01T00:00:00.000Z", contractEndedAt: "2026-01-01T00:00:00.000Z" };
const exportedData: TenantDataExport = { exportedAt: "2026-03-01T00:00:00.000Z", tenant, tables: {} };
const repository = (contract: TenantContract | null, data = exportedData) => {
  let exportCalls = 0;
  const tenantDataRepository: TenantDataRepository = {
    findTenantContract: async () => contract,
    listTenantIdsWithContractEnded: async () => [],
    exportTenantData: async () => {
      exportCalls += 1;
      return data;
    },
    deleteTenantData: async () => undefined,
  };
  return { tenantDataRepository, exportCalls: () => exportCalls };
};

describe("exportTenantDataForRetention", () => {
  it.each([
    ["contract-active", { ...tenant, contractEndedAt: null }, "export-unavailable"],
    ["deletion-due", tenant, "export-unavailable"],
  ] as const)("does not export when retention status is %s", async (retentionStatus, contract, status) => {
    const fake = repository(contract);
    await expect(exportTenantDataForRetention({ tenantId: "tenant-a", now: "2026-04-01T00:00:00.000Z" }, fake)).resolves.toEqual({ status, retentionStatus });
    expect(fake.exportCalls()).toBe(0);
  });

  it("exports an available tenant at the requested time", async () => {
    const fake = repository(tenant);
    const now = "2026-03-01T00:00:00.000Z";
    await expect(exportTenantDataForRetention({ tenantId: "tenant-a", now }, fake)).resolves.toEqual({ status: "exported", data: exportedData });
    expect(fake.exportCalls()).toBe(1);
  });

  it("returns tenant-not-found without exporting", async () => {
    const fake = repository(null);
    await expect(exportTenantDataForRetention({ tenantId: "missing", now: "2026-03-01T00:00:00.000Z" }, fake)).resolves.toEqual({ status: "tenant-not-found" });
    expect(fake.exportCalls()).toBe(0);
  });
});
