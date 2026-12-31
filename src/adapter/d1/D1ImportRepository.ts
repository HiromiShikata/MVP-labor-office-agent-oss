import type {
  ClientImportCommit,
  ImportClient,
  ImportDepartment,
  ImportRepository,
  ImportUploadRecord,
  OrganizationImportCommit,
  UserImportCommit,
} from "../../domain/usecase/adapter-interface/repository/import-repository";

const uploadRecordStatement = (
  db: D1Database,
  tenantId: string,
  actorUserId: string,
  kind: "users" | "organizations" | "clients",
  record: ImportUploadRecord,
) =>
  db
    .prepare("INSERT INTO upload_records(id,tenant_id,actor_user_id,kind,row_count,imported_count,created_at) VALUES(?,?,?,?,?,?,?)")
    .bind(record.id, tenantId, actorUserId, kind, record.rowCount, record.importedCount, record.createdAt);

export class D1ImportRepository implements ImportRepository {
  constructor(private readonly db: D1Database) {}
  async listDepartmentsInTenant(tenantId: string): Promise<ImportDepartment[]> {
    const rows = await this.db
      .prepare("SELECT id,name FROM organizations WHERE tenant_id=? AND kind='department' ORDER BY rowid")
      .bind(tenantId)
      .all<{ id: string; name: string }>();
    return rows.results.map((row) => ({ id: row.id, name: row.name }));
  }
  async listClientsInTenant(tenantId: string): Promise<ImportClient[]> {
    const rows = await this.db
      .prepare(
        "SELECT c.id,c.name,EXISTS(SELECT 1 FROM organizations o WHERE o.client_id=c.id) AS organized FROM clients c WHERE c.tenant_id=? ORDER BY c.rowid",
      )
      .bind(tenantId)
      .all<{ id: string; name: string; organized: number }>();
    return rows.results.map((row) => ({ id: row.id, name: row.name, organized: row.organized === 1 }));
  }
  async commitUserImport(input: UserImportCommit): Promise<void> {
    const statements = input.users.flatMap((user) => {
      const created = this.db
        .prepare("INSERT INTO users(id,tenant_id,name,email,password_hash,role,created_at) VALUES(?,?,?,?,?,NULL,?)")
        .bind(user.id, input.tenantId, user.name, user.email, user.passwordHash, input.uploadRecord.createdAt);
      const role = user.roleId === null ? [] : [this.db.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?,?)").bind(user.id, user.roleId)];
      const membership =
        user.organizationId === null
          ? []
          : [this.db.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES(?,?)").bind(user.id, user.organizationId)];
      return [created, ...role, ...membership];
    });
    statements.push(uploadRecordStatement(this.db, input.tenantId, input.actorUserId, "users", input.uploadRecord));
    await this.db.batch(statements);
  }
  async commitOrganizationImport(input: OrganizationImportCommit): Promise<void> {
    const statements = input.organizations.map((organization) =>
      organization.kind === "department"
        ? this.db
            .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES(?,?,'department',?,NULL,?,?)")
            .bind(organization.id, input.tenantId, organization.name, input.uploadRecord.createdAt, input.uploadRecord.createdAt)
        : this.db
            .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES(?,?,'client',NULL,?,?,?)")
            .bind(organization.id, input.tenantId, organization.clientId, input.uploadRecord.createdAt, input.uploadRecord.createdAt),
    );
    statements.push(uploadRecordStatement(this.db, input.tenantId, input.actorUserId, "organizations", input.uploadRecord));
    await this.db.batch(statements);
  }
  async commitClientImport(input: ClientImportCommit): Promise<void> {
    const statements = input.clients.map((client) =>
      this.db
        .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES(?,?,?,?,?,?,?,?)")
        .bind(client.id, client.name, client.prefecture, client.municipality, client.industry, client.employeeBand, client.createdAt, input.tenantId),
    );
    statements.push(uploadRecordStatement(this.db, input.tenantId, input.actorUserId, "clients", input.uploadRecord));
    await this.db.batch(statements);
  }
}
