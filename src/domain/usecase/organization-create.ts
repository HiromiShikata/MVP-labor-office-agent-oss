import type { User } from "../user/user";
import type { OrganizationRepository, OrganizationSummary } from "./adapter-interface/repository/organization-repository";

export type OrganizationCreateInput = { kind: "department"; name: string } | { kind: "client"; clientId: string };
const NAME_MAX_LENGTH = 64;

export async function createOrganization(
  ports: { organizationRepository: OrganizationRepository },
  request: { actor: User; input: OrganizationCreateInput },
  createdAt: string,
  newId: () => string,
) {
  const tenantId = request.actor.tenantId;
  if (tenantId === null) return { ok: false as const, error: "forbidden" as const };
  const { input } = request;
  if (input.kind === "department") {
    const name = input.name.trim();
    if (!name || name.length > NAME_MAX_LENGTH) return { ok: false as const, error: "invalid_organization_name" as const };
    const id = newId();
    await ports.organizationRepository.insertDepartment({ id, tenantId, name, createdAt });
    return {
      ok: true as const,
      organization: toSummary({ id, tenantId, kind: "department", name, clientId: null, createdAt }),
    };
  }
  const clientName = await ports.organizationRepository.findClientNameInTenant(tenantId, input.clientId);
  if (clientName === null) return { ok: false as const, error: "client_not_found" as const };
  const organizations = await ports.organizationRepository.listSummariesByTenant(tenantId);
  if (organizations.some((organization) => organization.clientId === input.clientId)) return { ok: false as const, error: "client_already_organized" as const };
  const id = newId();
  await ports.organizationRepository.insertClient({ id, tenantId, clientId: input.clientId, createdAt });
  return {
    ok: true as const,
    organization: toSummary({ id, tenantId, kind: "client", name: clientName, clientId: input.clientId, createdAt }),
  };
}

const toSummary = (value: {
  id: string;
  tenantId: string;
  kind: "department" | "client";
  name: string;
  clientId: string | null;
  createdAt: string;
}): OrganizationSummary => ({
  ...value,
  memberUserIds: [],
  viewerUserIds: [],
  updatedAt: value.createdAt,
});
