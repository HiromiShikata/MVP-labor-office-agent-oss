import { parseEmailAddress } from "../user/email-address";
import type { InitialPasswordGenerator } from "./adapter-interface/initial-password-generator";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
export async function createUser(
  ports: { userRepository: UserRepository; roleRepository: RoleRepository; passwordHasher: PasswordHasher; initialPasswordGenerator: InitialPasswordGenerator },
  input: { tenantId: string; name: string; email: string; roleIds: readonly string[] },
) {
  const name = input.name.trim();
  if (!name || name.length > 64) return { ok: false as const, error: "invalid_user_name" as const };
  const parsed = parseEmailAddress(input.email);
  if (parsed.outcome === "invalid") return { ok: false as const, error: "invalid_email" as const };
  if (await ports.userRepository.findByEmail(parsed.email)) return { ok: false as const, error: "email_taken" as const };
  const roleIds = [...new Set(input.roleIds)];
  for (const roleId of roleIds)
    if (!(await ports.roleRepository.findByIdInTenant(input.tenantId, roleId))) return { ok: false as const, error: "role_not_found" as const };
  const initialPassword = ports.initialPasswordGenerator.generate();
  const user = { id: crypto.randomUUID(), tenantId: input.tenantId, name, email: parsed.email, role: null, createdAt: new Date().toISOString() };
  await ports.userRepository.create(user, await ports.passwordHasher.hash(initialPassword));
  await ports.roleRepository.replaceRoleIdsForUser(input.tenantId, user.id, roleIds);
  return { ok: true as const, user: { id: user.id, tenantId: user.tenantId, name, email: user.email, fixedRole: null, roleIds }, initialPassword };
}
