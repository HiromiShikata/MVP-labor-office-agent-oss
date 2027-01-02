import type { User } from "../user/user";
import type { PermissionScope } from "./permission-scope";
import { ROLE_OPERATION_LEGACY_SCOPES, ROLE_OPERATIONS, type RoleOperationGrant } from "./role-operation";

export function effectiveRoleOperations(input: {
  actor: User;
  grantedScopes: readonly PermissionScope[];
  grantedOperations: readonly RoleOperationGrant[];
}): RoleOperationGrant[] {
  if (input.actor.role === "SuperAdmin") return [];
  return ROLE_OPERATIONS.flatMap((operation): RoleOperationGrant[] => {
    if (input.actor.role === "Owner") return [{ operation, visibility: "tenant" }];
    if (ROLE_OPERATION_LEGACY_SCOPES[operation].some((scope) => input.grantedScopes.includes(scope))) return [{ operation, visibility: "tenant" }];
    const grants = input.grantedOperations.filter((grant) => grant.operation === operation);
    if (grants.length === 0) return [];
    return [{ operation, visibility: grants.some((grant) => grant.visibility === "tenant") ? "tenant" : "viewable-organizations" }];
  });
}
