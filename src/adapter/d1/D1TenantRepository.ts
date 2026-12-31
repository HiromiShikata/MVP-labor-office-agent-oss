import type { TenantRepository } from "../../domain/usecase/adapter-interface/repository/tenant-repository";

type Row = { id: string; name: string; owner_name: string; owner_email: string; created_at: string };
export class D1TenantRepository implements TenantRepository {
  constructor(private readonly db: D1Database) {}
  async listTenantSummaries() {
    const rows = await this.db
      .prepare(
        "SELECT t.id,t.name,u.name AS owner_name,u.email AS owner_email,t.created_at FROM tenants t JOIN users u ON u.tenant_id=t.id AND u.role='Owner' ORDER BY t.created_at,t.id",
      )
      .all<Row>();
    return rows.results.map((row) => ({ id: row.id, name: row.name, ownerName: row.owner_name, ownerEmail: row.owner_email, createdAt: row.created_at }));
  }
  async findTenantSummaryById(tenantId: string) {
    const row = await this.db
      .prepare(
        "SELECT t.id,t.name,u.name AS owner_name,u.email AS owner_email,t.created_at FROM tenants t JOIN users u ON u.tenant_id=t.id AND u.role='Owner' WHERE t.id=?",
      )
      .bind(tenantId)
      .first<Row>();
    return row ? { id: row.id, name: row.name, ownerName: row.owner_name, ownerEmail: row.owner_email, createdAt: row.created_at } : null;
  }
  async renameTenant(tenantId: string, name: string) {
    await this.db.prepare("UPDATE tenants SET name=? WHERE id=?").bind(name, tenantId).run();
  }
  async createTenantWithOwner(input: Parameters<TenantRepository["createTenantWithOwner"]>[0]) {
    await this.db.batch([
      this.db.prepare("INSERT INTO tenants(id,name,created_at) VALUES(?,?,?)").bind(input.tenant.id, input.tenant.name, input.tenant.createdAt),
      this.db
        .prepare("INSERT INTO users(id,tenant_id,name,email,password_hash,role,created_at) VALUES(?,?,?,?,?,?,?)")
        .bind(
          input.owner.id,
          input.owner.tenantId,
          input.owner.name ?? null,
          input.owner.email,
          input.ownerPasswordHash,
          input.owner.role,
          input.owner.createdAt,
        ),
    ]);
  }
}
