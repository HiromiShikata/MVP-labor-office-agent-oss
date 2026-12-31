import type { User } from "../user/user";
import type { PermissionScope } from "./permission-scope";
import type { RoleOperation, RoleOperationGrant, RoleOperationVisibility } from "./role-operation";

export function checkRoleOperation(input: {
  actor: User;
  grantedScopes: readonly PermissionScope[];
  grantedOperations: readonly RoleOperationGrant[];
  operation: RoleOperation;
  visibility: RoleOperationVisibility;
  legacyScopes: Readonly<Record<RoleOperation, readonly PermissionScope[]>>;
}): "allowed" | "denied" {
  if (input.actor.role === "SuperAdmin" || input.actor.role === "Owner") return "allowed";
  if (input.grantedOperations.some((grant) => grant.operation === input.operation && (grant.visibility === "tenant" || grant.visibility === input.visibility)))
    return "allowed";
  return input.legacyScopes[input.operation].some((scope) => input.grantedScopes.includes(scope)) ? "allowed" : "denied";
}
