import type { RoleRepository } from "./adapter-interface/repository/role-repository";
export async function deleteRole(repository: RoleRepository, input: { tenantId: string; roleId: string }) {
  await repository.delete(input.tenantId, input.roleId);
  return { ok: true as const };
}
