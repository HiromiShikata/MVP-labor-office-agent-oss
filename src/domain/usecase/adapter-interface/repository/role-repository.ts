import type { PermissionScope } from "../../../role/permission-scope";
import type { Role } from "../../../role/role";
import type { RoleOperationGrant } from "../../../role/role-operation";
export interface RoleRepository {
  listByTenant(tenantId: string): Promise<Role[]>;
  findByIdInTenant(tenantId: string, roleId: string): Promise<Role | null>;
  findByNameInTenant(tenantId: string, name: string): Promise<Role | null>;
  create(role: Role): Promise<void>;
  update(role: Role): Promise<void>;
  delete(tenantId: string, roleId: string): Promise<void>;
  listScopesForUser(tenantId: string, userId: string): Promise<PermissionScope[]>;
  listOperationsForUser(tenantId: string, userId: string): Promise<RoleOperationGrant[]>;
  listRoleIdsForUser(tenantId: string, userId: string): Promise<string[]>;
  replaceRoleIdsForUser(tenantId: string, userId: string, roleIds: readonly string[]): Promise<void>;
}
