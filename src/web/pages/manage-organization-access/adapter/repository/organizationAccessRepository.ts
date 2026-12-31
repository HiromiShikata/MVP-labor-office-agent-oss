import { fetchJson } from "../../../../api/api-client";
import { listOrganizations } from "../../../manage-organizations/adapter/repository/organizationRepository";
import type { AccessUser } from "../../domain/organizationAccess";

export async function listAccessUsers(): Promise<AccessUser[]> {
  return (await fetchJson<{ users: AccessUser[] }>("/api/users")).users;
}

export async function replaceMemberOrganizations(userId: string, organizationIds: readonly string[]): Promise<void> {
  await fetchJson(`/api/users/${encodeURIComponent(userId)}/organizations`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ organizationIds }),
  });
}

export async function replaceViewableOrganizations(userId: string, organizationIds: readonly string[]): Promise<void> {
  await fetchJson(`/api/users/${encodeURIComponent(userId)}/organization-views`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ organizationIds }),
  });
}

export { listOrganizations };
