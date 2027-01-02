import type { RoleOperation } from "../role/role-operation";
import type { User } from "../user/user";
import type { ClientOptionRepository } from "./adapter-interface/repository/client-option-repository";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";

export async function clientOptions(
  ports: { clients: ClientOptionRepository; roles: RoleRepository },
  actor: User | null,
  operation: Extract<RoleOperation, "user-manage" | "organization-manage">,
) {
  if (!actor?.tenantId || actor.role === "SuperAdmin") return null;
  if (actor.role === "Owner") return ports.clients.listByTenant(actor.tenantId);
  const grants = await ports.roles.listOperationsForUser(actor.tenantId, actor.id);
  if (grants.some((grant) => grant.operation === operation && grant.visibility === "tenant")) return ports.clients.listByTenant(actor.tenantId);
  const scopes = await ports.roles.listScopesForUser(actor.tenantId, actor.id);
  if (operation === "organization-manage") return scopes.includes("organization") ? ports.clients.listByTenant(actor.tenantId) : null;
  if (grants.some((grant) => grant.operation === operation && grant.visibility === "viewable-organizations") || scopes.includes("user-and-role"))
    return ports.clients.listAssigned(actor.tenantId, actor.id);
  return null;
}
