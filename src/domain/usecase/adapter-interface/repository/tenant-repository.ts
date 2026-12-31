import type { Tenant } from "../../../tenant/tenant";
import type { User } from "../../../user/user";
export type TenantSummary = { id: string; name: string; ownerName: string; ownerEmail: string; createdAt: string };
export type TenantWithOwnerCreate = { tenant: Tenant; owner: User; ownerPasswordHash: string };
export interface TenantRepository {
  listTenantSummaries(): Promise<TenantSummary[]>;
  createTenantWithOwner(input: TenantWithOwnerCreate): Promise<void>;
  findTenantSummaryById(tenantId: string): Promise<TenantSummary | null>;
  renameTenant(tenantId: string, name: string): Promise<void>;
}
