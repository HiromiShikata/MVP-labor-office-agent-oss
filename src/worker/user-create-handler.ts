import type { Context } from "hono";
import { WebCryptoInitialPasswordGenerator } from "../adapter/crypto/WebCryptoInitialPasswordGenerator";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import { D1RoleRepository } from "../adapter/d1/D1RoleRepository";
import { D1UserRepository } from "../adapter/d1/D1UserRepository";
import { checkPermissionScopes } from "../domain/role/check-permission-scopes";
import { checkRoleOperation } from "../domain/role/check-role-operation";
import { isRoleOperation, ROLE_OPERATION_LEGACY_SCOPES } from "../domain/role/role-operation";
import { createUser } from "../domain/usecase/user-create";
import type { User } from "../domain/user/user";

type HandlerContext = Context<{ Bindings: { DB: D1Database }; Variables: { user: User | null } }>;
export const userCreateHandler = async (c: HandlerContext) => {
  let input: { name?: unknown; email?: unknown; roleIds?: unknown };
  try {
    input = await c.req.json();
  } catch {
    return c.json({ error: "invalid_body" }, 400);
  }
  const user = c.get("user");
  if (
    !user?.tenantId ||
    typeof input.name !== "string" ||
    typeof input.email !== "string" ||
    !Array.isArray(input.roleIds) ||
    input.roleIds.some((id: unknown) => typeof id !== "string")
  )
    return c.json({ error: "invalid_body" }, 400);
  if (user.role !== "Owner" && user.role !== "SuperAdmin") {
    const roleRepository = new D1RoleRepository(c.env.DB);
    const actorScopes = await roleRepository.listScopesForUser(user.tenantId, user.id);
    const actorOperations = await roleRepository.listOperationsForUser(user.tenantId, user.id);
    if (
      checkRoleOperation({
        actor: user,
        grantedScopes: actorScopes,
        grantedOperations: actorOperations,
        operation: "user-manage",
        visibility: "tenant",
        legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
      }) !== "allowed"
    )
      return c.json({ error: "scope_not_granted" }, 403);
    if (
      input.roleIds.length > 0 &&
      checkRoleOperation({
        actor: user,
        grantedScopes: actorScopes,
        grantedOperations: actorOperations,
        operation: "role-manage",
        visibility: "tenant",
        legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
      }) !== "allowed"
    )
      return c.json({ error: "scope_not_granted" }, 403);
    const requestedRoles = await Promise.all((input.roleIds as string[]).map((roleId) => roleRepository.findByIdInTenant(user.tenantId as string, roleId)));
    if (requestedRoles.some((role) => role === null)) return c.json({ error: "role_not_found" }, 400);
    const requiredScopes = [...new Set(requestedRoles.flatMap((role) => role?.scopes ?? []))];
    if (checkPermissionScopes({ grantedScopes: actorScopes, requiredScopes }) !== "allowed") return c.json({ error: "scope_not_granted" }, 403);
    for (const role of requestedRoles) {
      for (const grant of role?.operations ?? []) {
        if (
          !isRoleOperation(grant.operation) ||
          checkRoleOperation({
            actor: user,
            grantedScopes: actorScopes,
            grantedOperations: actorOperations,
            operation: grant.operation,
            visibility: grant.visibility,
            legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
          }) !== "allowed"
        )
          return c.json({ error: "scope_not_granted" }, 403);
      }
    }
  }
  const result = await createUser(
    {
      userRepository: new D1UserRepository(c.env.DB),
      roleRepository: new D1RoleRepository(c.env.DB),
      passwordHasher: new WebCryptoPasswordHasher(),
      initialPasswordGenerator: new WebCryptoInitialPasswordGenerator(),
    },
    { tenantId: user.tenantId, name: input.name, email: input.email, roleIds: input.roleIds },
  );
  if (!result.ok) return c.json({ error: result.error }, 400);
  return c.json({ user: result.user, initialPassword: result.initialPassword }, 201);
};
