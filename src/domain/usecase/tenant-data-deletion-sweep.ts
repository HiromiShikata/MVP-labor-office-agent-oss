import { tenantRetentionStatus } from "../tenant/tenant-retention";
import type { TenantDataRepository } from "./adapter-interface/repository/tenant-data-repository";

export async function sweepDeletableTenantData(
  input: { now: string; enabled: boolean },
  dependencies: { tenantDataRepository: TenantDataRepository },
): Promise<{ deletedTenantIds: string[] }> {
  if (!input.enabled) return { deletedTenantIds: [] };
  const tenantIds = await dependencies.tenantDataRepository.listTenantIdsWithContractEnded();
  const deletedTenantIds: string[] = [];
  const failures: unknown[] = [];
  for (const tenantId of tenantIds) {
    const tenant = await dependencies.tenantDataRepository.findTenantContract(tenantId);
    if (tenant === null || tenantRetentionStatus({ contractEndedAt: tenant.contractEndedAt, now: input.now }) !== "deletion-due") continue;
    try {
      await dependencies.tenantDataRepository.deleteTenantData(tenantId);
      deletedTenantIds.push(tenantId);
      console.log(tenantId);
    } catch (error) {
      failures.push(error);
    }
  }
  if (failures.length > 0) throw new AggregateError(failures, "Tenant data deletion sweep failed");
  return { deletedTenantIds };
}
