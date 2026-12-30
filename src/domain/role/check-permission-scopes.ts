import type { PermissionScope } from "./permission-scope";

export function checkPermissionScopes(input: { grantedScopes: readonly PermissionScope[]; requiredScopes: readonly PermissionScope[] }): "allowed" | "denied" {
  return input.requiredScopes.every((scope) => input.grantedScopes.includes(scope)) ? "allowed" : "denied";
}
