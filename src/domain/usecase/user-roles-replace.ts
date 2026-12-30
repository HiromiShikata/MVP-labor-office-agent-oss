import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
export async function replaceUserRoles(
  ports: { userRepository: UserRepository; roleRepository: RoleRepository },
  input: { tenantId: string; userId: string; roleIds: string[] },
) {
  if (!(await ports.userRepository.findByIdInTenant(input.tenantId, input.userId))) return { ok: false as const, error: "user_not_found" as const };
  const roleIds = [...new Set(input.roleIds)];
  for (const roleId of roleIds)
    if (!(await ports.roleRepository.findByIdInTenant(input.tenantId, roleId))) return { ok: false as const, error: "role_not_found" as const };
  await ports.roleRepository.replaceRoleIdsForUser(input.tenantId, input.userId, roleIds);
  return { ok: true as const, roleIds };
}
