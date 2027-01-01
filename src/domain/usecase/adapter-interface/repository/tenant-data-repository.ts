import type { TenantContract } from "../../../tenant/tenant-retention";

export type TenantDataExport = {
  exportedAt: string;
  tenant: TenantContract;
  tables: Record<string, Record<string, unknown>[]>;
  consents?: Record<string, unknown>[];
};
export type TenantDataRepository = {
  findTenantContract(tenantId: string): Promise<TenantContract | null>;
  listTenantIdsWithContractEnded(): Promise<string[]>;
  exportTenantData(tenantId: string, exportedAt: string): Promise<TenantDataExport>;
  deleteTenantData(tenantId: string): Promise<void>;
};
