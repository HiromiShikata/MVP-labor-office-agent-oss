import type { RoleOperationVisibility } from "../role/role-operation";
import type { User } from "../user/user";
import type { OrganizationRepository } from "./adapter-interface/repository/organization-repository";
import { isOrganizationManageableBy, isOrganizationVisibleTo } from "./organization-visibility";

const NAME_MAX_LENGTH = 64;

export async function updateOrganizationName(
  ports: { organizationRepository: OrganizationRepository },
  request: { actor: User; organizationId: string; name: string; operationVisibility?: RoleOperationVisibility },
  updatedAt: string,
) {
  const tenantId = request.actor.tenantId;
  if (tenantId === null) return { ok: false as const, error: "forbidden" as const };
  const organization = (await ports.organizationRepository.listSummariesByTenant(tenantId)).find((item) => item.id === request.organizationId);
  if (!organization) return { ok: false as const, error: "organization_not_found" as const };
  if (request.operationVisibility !== "tenant") {
    if (!isOrganizationVisibleTo(request.actor, organization)) return { ok: false as const, error: "organization_not_assigned" as const };
    const operationVisibilityProvided = typeof request.operationVisibility === "string" || request.operationVisibility === null;
    if (!operationVisibilityProvided && !isOrganizationManageableBy(request.actor, organization)) return { ok: false as const, error: "forbidden" as const };
  }
  if (organization.kind === "client") return { ok: false as const, error: "client_organization_not_renamable" as const };
  const name = request.name.trim();
  if (!name || name.length > NAME_MAX_LENGTH) return { ok: false as const, error: "invalid_organization_name" as const };
  await ports.organizationRepository.updateDepartmentName({ organizationId: organization.id, name, updatedAt });
  return { ok: true as const, organization: { ...organization, name, updatedAt } };
}
