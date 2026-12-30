import type { RoleRepository } from "./adapter-interface/repository/role-repository";
export function listRoles(repository: RoleRepository, input: { tenantId: string }) {
  return repository.listByTenant(input.tenantId);
}
