import { ApiError, fetchJson } from "../../../../api/api-client";
import type { RoleInput, RoleRecord } from "../../domain/role";

const jsonRequest = (method: string, body: unknown) => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export async function listRoles(): Promise<RoleRecord[]> {
  return (await fetchJson<{ roles: RoleRecord[] }>("/api/roles")).roles;
}

export async function createRole(input: RoleInput): Promise<RoleRecord> {
  return (await fetchJson<{ role: RoleRecord }>("/api/roles", jsonRequest("POST", input))).role;
}

export async function updateRole(roleId: string, input: RoleInput): Promise<RoleRecord> {
  return (await fetchJson<{ role: RoleRecord }>(`/api/roles/${encodeURIComponent(roleId)}`, jsonRequest("PUT", input))).role;
}

export async function deleteRole(roleId: string): Promise<void> {
  const response = await globalThis.fetch(`/api/roles/${encodeURIComponent(roleId)}`, { method: "DELETE" });
  if (!response.ok) throw new ApiError(response.status, ((await response.json().catch(() => null)) as { error?: string } | null)?.error ?? null);
}
