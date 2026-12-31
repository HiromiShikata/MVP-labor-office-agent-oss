import type { ClientCompanyMembership } from "../../../user/client-company-user";

export type OrganizationKind = "department" | "client";
export type OrganizationSummary = {
  id: string;
  tenantId: string;
  kind: OrganizationKind;
  name: string;
  clientId: string | null;
  memberUserIds: string[];
  viewerUserIds: string[];
  createdAt: string;
  updatedAt: string;
};
export interface OrganizationRepository {
  listSummariesByTenant(tenantId: string): Promise<OrganizationSummary[]>;
  isUserVisibleToActor(actorUserId: string, targetUserId: string): Promise<boolean>;
  listMembershipsForUser(userId: string): Promise<ClientCompanyMembership[]>;
  findClientNameInTenant(tenantId: string, clientId: string): Promise<string | null>;
  insertDepartment(input: { id: string; tenantId: string; name: string; createdAt: string }): Promise<void>;
  insertClient(input: { id: string; tenantId: string; clientId: string; createdAt: string }): Promise<void>;
  updateDepartmentName(input: { organizationId: string; name: string; updatedAt: string }): Promise<void>;
  replaceMemberships(input: { userId: string; organizationIds: readonly string[]; manageableOrganizationIds: readonly string[] }): Promise<void>;
  replaceViewGrants(input: { userId: string; organizationIds: readonly string[]; manageableOrganizationIds: readonly string[] }): Promise<void>;
}
