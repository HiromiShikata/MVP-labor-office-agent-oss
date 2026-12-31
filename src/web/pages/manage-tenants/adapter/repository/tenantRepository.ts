import { fetchJson } from "../../../../api/api-client";
import type { TenantCreated, TenantCreateInput, TenantOwnerInput, TenantOwnerReplaced, TenantRecord } from "../../domain/tenant";

export async function listTenants(): Promise<TenantRecord[]> {
  const body = await fetchJson<{ tenants: TenantRecord[] }>("/api/tenants");
  return body.tenants;
}

export async function createTenant(input: TenantCreateInput): Promise<TenantCreated> {
  return fetchJson<TenantCreated>("/api/tenants", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}

export async function replaceTenantOwner(tenantId: string, input: TenantOwnerInput): Promise<TenantOwnerReplaced> {
  return fetchJson<TenantOwnerReplaced>(`/api/tenants/${encodeURIComponent(tenantId)}/owner`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
}
