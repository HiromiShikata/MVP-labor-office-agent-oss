export type OrganizationKind = "department" | "client";
export type OrganizationGroup = "affiliation" | "client";
export type OrganizationRecord = {
  id: string;
  kind: OrganizationKind;
  name: string;
  clientId: string | null;
  memberUserIds: string[];
  viewerUserIds: string[];
};
export type ClientOption = { id: string; name: string };
export type OrganizationCreateInput = { kind: "department"; name: string } | { kind: "client"; clientId: string };
export type DepartmentNameError = "name-required";

export function organizationGroupFromSearch(search: string): OrganizationGroup {
  return new URLSearchParams(search).get("group") === "client" ? "client" : "affiliation";
}

export function kindOfGroup(group: OrganizationGroup): OrganizationKind {
  return group === "client" ? "client" : "department";
}

export function organizationsOfGroup(group: OrganizationGroup, organizations: readonly OrganizationRecord[]): OrganizationRecord[] {
  return organizations.filter((organization) => organization.kind === kindOfGroup(group));
}

export function clientsWithoutOrganization(clients: readonly ClientOption[], organizations: readonly OrganizationRecord[]): ClientOption[] {
  const registered = new Set(organizations.filter((organization) => organization.kind === "client").map((organization) => organization.clientId));
  return clients.filter((client) => !registered.has(client.id));
}

export function validateDepartmentName(name: string): DepartmentNameError | null {
  return name.trim() === "" ? "name-required" : null;
}
