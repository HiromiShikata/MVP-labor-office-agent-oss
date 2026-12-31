import { type TenantRetentionStatus, tenantRetentionStatus } from "../tenant/tenant-retention";
import type { TenantDataExport, TenantDataRepository } from "./adapter-interface/repository/tenant-data-repository";

export type TenantDataExportOutcome =
  { status: "exported"; data: TenantDataExport } | { status: "export-unavailable"; retentionStatus: TenantRetentionStatus } | { status: "tenant-not-found" };

export async function exportTenantDataForRetention(
  input: { tenantId: string; now: string },
  dependencies: { tenantDataRepository: TenantDataRepository },
): Promise<TenantDataExportOutcome> {
  const tenant = await dependencies.tenantDataRepository.findTenantContract(input.tenantId);
  if (tenant === null) return { status: "tenant-not-found" };
  const status = tenantRetentionStatus({ contractEndedAt: tenant.contractEndedAt, now: input.now });
  if (status !== "export-available") return { status: "export-unavailable", retentionStatus: status };
  return { status: "exported", data: await dependencies.tenantDataRepository.exportTenantData(input.tenantId, input.now) };
}
