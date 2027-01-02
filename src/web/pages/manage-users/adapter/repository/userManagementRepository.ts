import { fetchJson } from "../../../../api/api-client";
import type { ClientChoice, IssuedUser, OrganizationOption, RoleOption, UserAccess, UserIssueInput, UserRecord } from "../../domain/user";

const jsonHeaders = { "content-type": "application/json" };

export async function listUsers(): Promise<UserRecord[]> {
  return (await fetchJson<{ users: UserRecord[] }>("/api/users")).users;
}

export async function listRoles(): Promise<RoleOption[]> {
  return (await fetchJson<{ roles: RoleOption[] }>("/api/roles")).roles;
}

export async function listOrganizations(): Promise<OrganizationOption[]> {
  return (await fetchJson<{ organizations: OrganizationOption[] }>("/api/organizations")).organizations;
}

export async function issueUser(input: UserIssueInput): Promise<IssuedUser> {
  const created = await fetchJson<{ user: { id: string; name?: string; email: string }; initialPassword: string }>("/api/users", {
    method: "POST",
    headers: jsonHeaders,
    body: JSON.stringify({ name: input.name.trim(), email: input.email.trim(), roleIds: input.roleId === null ? [] : [input.roleId] }),
  });
  if (input.organizationId !== null) {
    await fetchJson(`/api/users/${encodeURIComponent(created.user.id)}/organizations`, {
      method: "PUT",
      headers: jsonHeaders,
      body: JSON.stringify({ organizationIds: [input.organizationId] }),
    });
  }
  return { userId: created.user.id, name: created.user.name ?? input.name, email: created.user.email, initialPassword: created.initialPassword };
}

export async function listAssignableClients(): Promise<ClientChoice[]> {
  return (await fetchJson<{ clients: ClientChoice[] }>("/api/users/assignable-clients")).clients;
}

export async function replaceUserRoles(access: UserAccess): Promise<void> {
  await fetchJson(`/api/users/${encodeURIComponent(access.userId)}/roles`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ roleIds: access.roleIds }),
  });
}

export async function replaceUserClients(access: UserAccess): Promise<void> {
  await fetchJson(`/api/users/${encodeURIComponent(access.userId)}/clients`, {
    method: "PUT",
    headers: jsonHeaders,
    body: JSON.stringify({ clientIds: access.clientIds }),
  });
}
