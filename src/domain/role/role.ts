import type { PermissionScope } from "./permission-scope";
import type { RoleOperationGrant } from "./role-operation";
export type Role = { id: string; tenantId: string; name: string; scopes: readonly PermissionScope[]; operations?: readonly RoleOperationGrant[] };
