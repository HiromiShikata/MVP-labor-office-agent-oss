import type { User } from "../user/user";
import type { PermissionScope } from "./permission-scope";
export function checkPermissionScope(input: { user: User; grantedScopes: readonly PermissionScope[]; requiredScope: PermissionScope }): "allowed" | "denied" {
  return input.user.role === "SuperAdmin" || input.user.role === "Owner" || input.grantedScopes.includes(input.requiredScope) ? "allowed" : "denied";
}
