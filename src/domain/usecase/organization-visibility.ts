import type { RoleOperationVisibility } from "../role/role-operation";
import type { User } from "../user/user";
import type { OrganizationSummary } from "./adapter-interface/repository/organization-repository";
export const isOrganizationVisibleTo = (actor: User, organization: OrganizationSummary, operationVisibility?: RoleOperationVisibility): boolean =>
  operationVisibility === "tenant" || actor.role === "Owner" || organization.memberUserIds.includes(actor.id) || organization.viewerUserIds.includes(actor.id);
export const isOrganizationManageableBy = (
  actor: User,
  organization: OrganizationSummary,
  operationVisibility?: RoleOperationVisibility,
  legacyOrganizationScope = false,
): boolean =>
  operationVisibility === "tenant" ||
  actor.role === "Owner" ||
  (operationVisibility === "viewable-organizations"
    ? organization.viewerUserIds.includes(actor.id) || (legacyOrganizationScope && organization.memberUserIds.includes(actor.id))
    : organization.memberUserIds.includes(actor.id));
