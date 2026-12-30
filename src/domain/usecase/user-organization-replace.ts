import type { RoleOperationVisibility } from "../role/role-operation";
import type { User } from "../user/user";
import type { OrganizationRepository } from "./adapter-interface/repository/organization-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { isOrganizationManageableBy } from "./organization-visibility";

export type UserOrganizationGrant = "membership" | "view";

export async function replaceUserOrganizations(
  ports: { organizationRepository: OrganizationRepository; userRepository: UserRepository },
  request: {
    actor: User;
    userId: string;
    organizationIds: readonly string[];
    grant: UserOrganizationGrant;
    operationVisibility?: RoleOperationVisibility;
    legacyOrganizationScope?: boolean;
  },
) {
  const tenantId = request.actor.tenantId;
  if (tenantId === null) return { ok: false as const, error: "forbidden" as const };
  if (!(await ports.userRepository.findByIdInTenant(tenantId, request.userId))) return { ok: false as const, error: "user_not_found" as const };
  if (
    request.operationVisibility === "viewable-organizations" &&
    !request.legacyOrganizationScope &&
    !(await ports.organizationRepository.isUserVisibleToActor(request.actor.id, request.userId))
  )
    return { ok: false as const, error: "forbidden" as const };
  const organizationIds = [...new Set(request.organizationIds)];
  const organizations = await ports.organizationRepository.listSummariesByTenant(tenantId);
  for (const organizationId of organizationIds) {
    const organization = organizations.find((item) => item.id === organizationId);
    if (!organization) return { ok: false as const, error: "organization_not_found" as const };
    if (!isOrganizationManageableBy(request.actor, organization, request.operationVisibility, request.legacyOrganizationScope))
      return { ok: false as const, error: "organization_not_assigned" as const };
  }
  const manageableOrganizationIds = organizations
    .filter((item) => isOrganizationManageableBy(request.actor, item, request.operationVisibility, request.legacyOrganizationScope))
    .map((item) => item.id);
  const input = { userId: request.userId, organizationIds, manageableOrganizationIds };
  if (request.grant === "membership") await ports.organizationRepository.replaceMemberships(input);
  else await ports.organizationRepository.replaceViewGrants(input);
  return { ok: true as const, organizationIds };
}
