import type { PermissionScope } from "../../domain/role/permission-scope";
import { PERMISSION_SCOPES } from "../../domain/role/permission-scope";
import type { Role } from "../../domain/role/role";
import { ROLE_OPERATIONS, type RoleOperationGrant } from "../../domain/role/role-operation";
import type { RoleRepository } from "../../domain/usecase/adapter-interface/repository/role-repository";

type RoleRow = { id: string; tenant_id: string; name: string };
type ScopeRow = { scope: PermissionScope };
type OperationRow = { operation: RoleOperationGrant["operation"]; visibility: RoleOperationGrant["visibility"] };
const mapRole = (row: RoleRow, scopes: PermissionScope[], operations: RoleOperationGrant[]): Role => ({
  id: row.id,
  tenantId: row.tenant_id,
  name: row.name,
  scopes,
  operations,
});
export class D1RoleRepository implements RoleRepository {
  constructor(private readonly db: D1Database) {}
  async listByTenant(tenantId: string) {
    const rows = await this.db.prepare("SELECT id,tenant_id,name FROM roles WHERE tenant_id=? ORDER BY rowid").bind(tenantId).all<RoleRow>();
    return Promise.all(rows.results.map(async (row) => mapRole(row, await this.listScopes(row.id), await this.listOperations(row.id))));
  }
  async findByIdInTenant(tenantId: string, roleId: string) {
    const row = await this.db.prepare("SELECT id,tenant_id,name FROM roles WHERE tenant_id=? AND id=?").bind(tenantId, roleId).first<RoleRow>();
    if (!row) return null;
    return mapRole(row, await this.listScopes(row.id), await this.listOperations(row.id));
  }
  async findByNameInTenant(tenantId: string, name: string) {
    const row = await this.db.prepare("SELECT id,tenant_id,name FROM roles WHERE tenant_id=? AND name=?").bind(tenantId, name).first<RoleRow>();
    return row ? mapRole(row, await this.listScopes(row.id), await this.listOperations(row.id)) : null;
  }
  async create(role: Role) {
    await this.db
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES(?,?,?,?)")
      .bind(role.id, role.tenantId, role.name, new Date().toISOString())
      .run();
    for (const scope of role.scopes) await this.db.prepare("INSERT INTO role_scopes(role_id,scope) VALUES(?,?)").bind(role.id, scope).run();
    if (role.operations !== undefined)
      for (const grant of role.operations)
        await this.db.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES(?,?,?)").bind(role.id, grant.operation, grant.visibility).run();
  }
  async update(role: Role) {
    const statements = [
      this.db.prepare("UPDATE roles SET name=? WHERE tenant_id=? AND id=?").bind(role.name, role.tenantId, role.id),
      this.db.prepare("DELETE FROM role_scopes WHERE role_id=?").bind(role.id),
      ...role.scopes.map((scope) => this.db.prepare("INSERT INTO role_scopes(role_id,scope) VALUES(?,?)").bind(role.id, scope)),
    ];
    if (role.operations !== undefined) {
      statements.push(this.db.prepare("DELETE FROM role_operations WHERE role_id=?").bind(role.id));
      statements.push(
        ...role.operations.map((grant) =>
          this.db.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES(?,?,?)").bind(role.id, grant.operation, grant.visibility),
        ),
      );
    }
    await this.db.batch(statements);
  }
  async delete(tenantId: string, roleId: string) {
    await this.db.prepare("DELETE FROM roles WHERE tenant_id=? AND id=?").bind(tenantId, roleId).run();
  }
  async listScopesForUser(tenantId: string, userId: string) {
    const rows = await this.db
      .prepare(
        "SELECT DISTINCT rs.scope FROM role_scopes rs JOIN user_roles ur ON ur.role_id=rs.role_id JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.tenant_id=?",
      )
      .bind(userId, tenantId)
      .all<ScopeRow>();
    return rows.results.map((row) => row.scope);
  }
  async listOperationsForUser(tenantId: string, userId: string) {
    const rows = await this.db
      .prepare(
        "SELECT DISTINCT ro.operation,ro.visibility FROM role_operations ro JOIN user_roles ur ON ur.role_id=ro.role_id JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.tenant_id=?",
      )
      .bind(userId, tenantId)
      .all<OperationRow>();
    const widestByOperation = new Map<RoleOperationGrant["operation"], RoleOperationGrant>();
    for (const grant of rows.results) {
      const current = widestByOperation.get(grant.operation);
      if (!current || (current.visibility === "viewable-organizations" && grant.visibility === "tenant")) widestByOperation.set(grant.operation, grant);
    }
    return [...widestByOperation.values()].sort((left, right) => ROLE_OPERATIONS.indexOf(left.operation) - ROLE_OPERATIONS.indexOf(right.operation));
  }
  async listRoleIdsForUser(tenantId: string, userId: string) {
    const rows = await this.db
      .prepare("SELECT ur.role_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.tenant_id=? ORDER BY ur.role_id")
      .bind(userId, tenantId)
      .all<{ role_id: string }>();
    return rows.results.map((row) => row.role_id);
  }
  async replaceRoleIdsForUser(tenantId: string, userId: string, roleIds: readonly string[]) {
    await this.db.prepare("DELETE FROM user_roles WHERE user_id=? AND role_id IN (SELECT id FROM roles WHERE tenant_id=?)").bind(userId, tenantId).run();
    for (const roleId of roleIds) await this.db.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?,?)").bind(userId, roleId).run();
  }
  private async listScopes(roleId: string) {
    const rows = await this.db.prepare("SELECT scope FROM role_scopes WHERE role_id=?").bind(roleId).all<ScopeRow>();
    return rows.results.map((row) => row.scope).sort((left, right) => PERMISSION_SCOPES.indexOf(left) - PERMISSION_SCOPES.indexOf(right));
  }
  private async listOperations(roleId: string) {
    const rows = await this.db.prepare("SELECT operation,visibility FROM role_operations WHERE role_id=? ORDER BY rowid").bind(roleId).all<OperationRow>();
    return rows.results.sort((left, right) => ROLE_OPERATIONS.indexOf(left.operation) - ROLE_OPERATIONS.indexOf(right.operation));
  }
}
