import type { OrganizationKind, OrganizationRepository, OrganizationSummary } from "../../domain/usecase/adapter-interface/repository/organization-repository";
import type { ClientCompanyMembership } from "../../domain/user/client-company-user";

type OrganizationRow = {
  id: string;
  tenant_id: string;
  kind: OrganizationKind;
  name: string;
  client_id: string | null;
  created_at: string;
  updated_at: string;
};
type GrantRow = { organization_id: string; user_id: string };
type ReplaceGrantsInput = { userId: string; organizationIds: readonly string[]; manageableOrganizationIds: readonly string[] };

export class D1OrganizationRepository implements OrganizationRepository {
  constructor(private readonly db: D1Database) {}

  async listSummariesByTenant(tenantId: string): Promise<OrganizationSummary[]> {
    const rows = await this.db
      .prepare(
        "SELECT o.id,o.tenant_id,o.kind,COALESCE(o.name,c.name) AS name,o.client_id,o.created_at,o.updated_at FROM organizations o LEFT JOIN clients c ON c.id=o.client_id WHERE o.tenant_id=? ORDER BY o.created_at,o.id",
      )
      .bind(tenantId)
      .all<OrganizationRow>();
    const memberships = await this.db
      .prepare(
        "SELECT m.organization_id,m.user_id FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id WHERE o.tenant_id=? ORDER BY m.user_id",
      )
      .bind(tenantId)
      .all<GrantRow>();
    const views = await this.db
      .prepare(
        "SELECT g.organization_id,g.user_id FROM organization_view_grants g JOIN organizations o ON o.id=g.organization_id WHERE o.tenant_id=? ORDER BY g.user_id",
      )
      .bind(tenantId)
      .all<GrantRow>();
    return rows.results.map((row) => ({
      id: row.id,
      tenantId: row.tenant_id,
      kind: row.kind,
      name: row.name,
      clientId: row.client_id,
      memberUserIds: memberships.results.filter((grant) => grant.organization_id === row.id).map((grant) => grant.user_id),
      viewerUserIds: views.results.filter((grant) => grant.organization_id === row.id).map((grant) => grant.user_id),
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    }));
  }

  async isUserVisibleToActor(actorUserId: string, targetUserId: string): Promise<boolean> {
    const row = await this.db
      .prepare(
        "SELECT 1 AS found FROM organization_memberships m JOIN organization_view_grants g ON g.organization_id=m.organization_id WHERE m.user_id=? AND g.user_id=? LIMIT 1",
      )
      .bind(targetUserId, actorUserId)
      .first<{ found: number }>();
    return row !== null;
  }

  async listMembershipsForUser(userId: string): Promise<ClientCompanyMembership[]> {
    const rows = await this.db
      .prepare(
        "SELECT o.kind AS kind, o.client_id AS clientId FROM organization_memberships m JOIN organizations o ON o.id = m.organization_id WHERE m.user_id = ?",
      )
      .bind(userId)
      .all<{ kind: OrganizationKind; clientId: string | null }>();
    return (rows.results ?? []).map((row) => ({ kind: row.kind, clientId: row.clientId }));
  }

  async findClientNameInTenant(tenantId: string, clientId: string): Promise<string | null> {
    const row = await this.db.prepare("SELECT name FROM clients WHERE id=? AND tenant_id=?").bind(clientId, tenantId).first<{ name: string }>();
    return row?.name ?? null;
  }

  async insertDepartment(input: { id: string; tenantId: string; name: string; createdAt: string }): Promise<void> {
    await this.db
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES(?,?,'department',?,NULL,?,?)")
      .bind(input.id, input.tenantId, input.name, input.createdAt, input.createdAt)
      .run();
  }

  async insertClient(input: { id: string; tenantId: string; clientId: string; createdAt: string }): Promise<void> {
    await this.db
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES(?,?,'client',NULL,?,?,?)")
      .bind(input.id, input.tenantId, input.clientId, input.createdAt, input.createdAt)
      .run();
  }

  async updateDepartmentName(input: { organizationId: string; name: string; updatedAt: string }): Promise<void> {
    await this.db
      .prepare("UPDATE organizations SET name=?,updated_at=? WHERE id=? AND kind='department'")
      .bind(input.name, input.updatedAt, input.organizationId)
      .run();
  }

  async replaceMemberships(input: ReplaceGrantsInput): Promise<void> {
    await this.replaceGrants("organization_memberships", input);
  }

  async replaceViewGrants(input: ReplaceGrantsInput): Promise<void> {
    await this.replaceGrants("organization_view_grants", input);
  }

  private async replaceGrants(table: "organization_memberships" | "organization_view_grants", input: ReplaceGrantsInput) {
    const manageable = [...input.manageableOrganizationIds];
    const deletions =
      manageable.length === 0
        ? []
        : [
            this.db
              .prepare(`DELETE FROM ${table} WHERE user_id=? AND organization_id IN (${manageable.map(() => "?").join(",")})`)
              .bind(input.userId, ...manageable),
          ];
    await this.db.batch([
      ...deletions,
      ...input.organizationIds.map((organizationId) =>
        this.db.prepare(`INSERT INTO ${table}(user_id,organization_id) VALUES(?,?)`).bind(input.userId, organizationId),
      ),
    ]);
  }
}
