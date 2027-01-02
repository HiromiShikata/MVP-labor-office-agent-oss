import type { OrganizationRecord } from "../../manage-organizations/domain/organization";

export type AccessUser = { id: string; name?: string; email: string };
export function selectedUserIdFromSearch(search: string): string | null {
  return new URLSearchParams(search).get("user");
}

export function viewableOrganizationIds(userId: string, organizations: readonly OrganizationRecord[]): string[] {
  return organizations.filter((organization) => organization.viewerUserIds.includes(userId)).map((organization) => organization.id);
}

export function addableOrganizations(userId: string, organizations: readonly OrganizationRecord[]): OrganizationRecord[] {
  const viewable = new Set(viewableOrganizationIds(userId, organizations));
  return organizations.filter((organization) => !viewable.has(organization.id));
}

export function withViewableOrganization(currentIds: readonly string[], organizationId: string): string[] {
  return currentIds.includes(organizationId) ? [...currentIds] : [...currentIds, organizationId];
}

export function withoutViewableOrganization(currentIds: readonly string[], organizationId: string): string[] {
  return currentIds.filter((id) => id !== organizationId);
}
