export const TENANT_RETENTION_DAYS = 90;

export type TenantContract = { id: string; name: string; createdAt: string; contractEndedAt: string | null };
export type TenantRetentionStatus = "contract-active" | "export-available" | "deletion-due";

export function tenantRetentionStatus(input: { contractEndedAt: string | null; now: string }): TenantRetentionStatus {
  if (input.contractEndedAt === null) return "contract-active";
  const deletionDueAt = Date.parse(input.contractEndedAt) + TENANT_RETENTION_DAYS * 24 * 60 * 60 * 1000;
  return Date.parse(input.now) < deletionDueAt ? "export-available" : "deletion-due";
}

export const tenantExportDeadlineAt = (contractEndedAt: string): string =>
  new Date(Date.parse(contractEndedAt) + TENANT_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
