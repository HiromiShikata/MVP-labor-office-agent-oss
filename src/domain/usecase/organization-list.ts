import type { RoleOperationVisibility } from "../role/role-operation";
import type { User } from "../user/user";
import type { OrganizationRepository } from "./adapter-interface/repository/organization-repository";
import { isOrganizationVisibleTo } from "./organization-visibility";

export async function listOrganizations(
  ports: { organizationRepository: OrganizationRepository },
  request: { actor: User; operationVisibility?: RoleOperationVisibility },
) {
  const tenantId = request.actor.tenantId;
  if (tenantId === null) return { ok: false as const, error: "forbidden" as const };
  const organizations = await ports.organizationRepository.listSummariesByTenant(tenantId);
  return {
    ok: true as const,
    organizations: organizations.filter((organization) => isOrganizationVisibleTo(request.actor, organization, request.operationVisibility)),
  };
}
