import { isPermissionScope, type PermissionScope } from "../role/permission-scope";
import { isRoleOperation, isRoleOperationVisibility, ROLE_OPERATION_LEGACY_SCOPES, type RoleOperationGrant } from "../role/role-operation";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
export type RoleWriteError =
  "invalid_role_name" | "reserved_role_name" | "invalid_scope" | "scope_operation_conflict" | "role_name_taken" | "invalid_operation" | "invalid_visibility";
const validate = (
  name: string,
  scopes: string[],
  operations: RoleOperationGrant[] = [],
): { name: string; scopes: PermissionScope[]; operations: RoleOperationGrant[] } | RoleWriteError => {
  const trimmed = name.trim();
  if (!trimmed || trimmed.length > 64) return "invalid_role_name";
  if (trimmed === "SuperAdmin" || trimmed === "Owner") return "reserved_role_name";
  if (scopes.some((scope) => !isPermissionScope(scope))) return "invalid_scope";
  const operationNames = operations.map((grant) => grant.operation);
  if (operationNames.some((operation) => !isRoleOperation(operation)) || new Set(operationNames).size !== operationNames.length) return "invalid_operation";
  if (operations.some((grant) => !isRoleOperationVisibility(grant.visibility))) return "invalid_visibility";
  const operationMappedScopes = new Set<string>(Object.values(ROLE_OPERATION_LEGACY_SCOPES).flat());
  if (operations.length > 0 && scopes.some((scope) => operationMappedScopes.has(scope))) return "scope_operation_conflict";
  return { name: trimmed, scopes: [...new Set(scopes)] as PermissionScope[], operations };
};
export async function createRole(
  repository: RoleRepository,
  input: { tenantId: string; name: string; scopes: string[]; operations?: RoleOperationGrant[] | null },
  _now: () => Date,
  newId: () => string,
) {
  const validated = validate(input.name, input.scopes, input.operations ?? []);
  if (typeof validated === "string") return { ok: false as const, error: validated };
  if ((await repository.listByTenant(input.tenantId)).some((role) => role.tenantId === input.tenantId && role.name === validated.name))
    return { ok: false as const, error: "role_name_taken" as const };
  const roleId = newId();
  const operationsProvided = typeof input.operations === "object";
  const role = !operationsProvided
    ? { id: roleId, tenantId: input.tenantId, name: validated.name, scopes: validated.scopes }
    : { id: roleId, tenantId: input.tenantId, name: validated.name, scopes: validated.scopes, operations: validated.operations };
  await repository.create(role);
  return { ok: true as const, role };
}
export { validate as validateRoleInput };
