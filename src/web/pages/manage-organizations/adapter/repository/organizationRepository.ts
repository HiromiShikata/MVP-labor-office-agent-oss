import { fetchJson } from "../../../../api/api-client";
import type { ClientOption, OrganizationCreateInput, OrganizationRecord } from "../../domain/organization";

export async function listOrganizations(): Promise<OrganizationRecord[]> {
  return (await fetchJson<{ organizations: OrganizationRecord[] }>("/api/organizations")).organizations;
}

export async function listClientOptions(): Promise<ClientOption[]> {
  const body = await fetchJson<{ clients: ClientOption[] }>("/api/organizations/client-options");
  return body.clients.map((client) => ({ id: client.id, name: client.name }));
}

export async function createOrganization(input: OrganizationCreateInput): Promise<OrganizationRecord> {
  const body = await fetchJson<{ organization: OrganizationRecord }>("/api/organizations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  return body.organization;
}

export async function renameOrganization(organizationId: string, name: string): Promise<void> {
  await fetchJson(`/api/organizations/${encodeURIComponent(organizationId)}`, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ name }),
  });
}
