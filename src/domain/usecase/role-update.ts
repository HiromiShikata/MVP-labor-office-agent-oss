import type { RoleOperationGrant } from "../role/role-operation";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import { validateRoleInput } from "./role-create";
export async function updateRole(
  repository: RoleRepository,
  input: { tenantId: string; roleId: string; name: string; scopes: string[]; operations?: RoleOperationGrant[] | null },
  _now: () => Date,
) {
  const current = await repository.findByIdInTenant(input.tenantId, input.roleId);
  if (!current) return { ok: false as const, error: "role_not_found" as const };
  const validated = validateRoleInput(input.name, input.scopes, input.operations ?? [...(current.operations ?? [])]);
  if (typeof validated === "string") return { ok: false as const, error: validated };
  const duplicate = (await repository.listByTenant(input.tenantId)).find((role) => role.tenantId === input.tenantId && role.name === validated.name);
  if (duplicate && duplicate.id !== input.roleId) return { ok: false as const, error: "role_name_taken" as const };
  const operationsProvided = typeof input.operations === "object";
  const role = !operationsProvided
    ? { ...current, name: validated.name, scopes: validated.scopes }
    : { ...current, name: validated.name, scopes: validated.scopes, operations: validated.operations };
  await repository.update(role);
  return { ok: true as const, role };
}
