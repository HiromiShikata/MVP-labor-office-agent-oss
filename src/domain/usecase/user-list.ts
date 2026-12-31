import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserClientRepository } from "./adapter-interface/repository/user-client-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
export async function listUsers(
  ports: { userRepository: UserRepository; roleRepository: RoleRepository; userClientRepository: UserClientRepository },
  input: { tenantId: string },
) {
  return Promise.all(
    (await ports.userRepository.listByTenant(input.tenantId)).map(async (user) => ({
      id: user.id,
      ...(user.name ? { name: user.name } : {}),
      email: user.email,
      fixedRole: user.role,
      roleIds: await ports.roleRepository.listRoleIdsForUser(input.tenantId, user.id),
      clientIds: await ports.userClientRepository.listClientIdsForUser(user.id),
    })),
  );
}
