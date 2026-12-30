import type { UserRepository } from "../../domain/usecase/adapter-interface/repository/user-repository";
import type { UserRole } from "../../domain/user/user";

type Record = { id: string; tenant_id: string | null; name: string | null; email: string; password_hash: string; role: UserRole | null; created_at: string };
const map = (row: Record) => ({
  id: row.id,
  tenantId: row.tenant_id,
  ...(row.name === null ? {} : { name: row.name }),
  email: row.email,
  role: row.role,
  createdAt: row.created_at,
});
export class D1UserRepository implements UserRepository {
  constructor(private readonly db: D1Database) {}
  async findByEmail(email: string) {
    const row = await this.db.prepare("SELECT id,tenant_id,name,email,password_hash,role,created_at FROM users WHERE email=?").bind(email).first<Record>();
    return row ? { user: map(row), passwordHash: row.password_hash } : null;
  }
  async findById(id: string) {
    const row = await this.db.prepare("SELECT id,tenant_id,name,email,password_hash,role,created_at FROM users WHERE id=?").bind(id).first<Record>();
    return row ? map(row) : null;
  }
  async create(user: Parameters<UserRepository["create"]>[0], passwordHash: string) {
    await this.db
      .prepare("INSERT INTO users(id,tenant_id,name,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?,?)")
      .bind(user.id, user.tenantId, user.name ?? null, user.email, passwordHash, user.role, user.createdAt)
      .run();
  }
  async listByTenant(tenantId: string) {
    const rows = await this.db
      .prepare("SELECT id,tenant_id,name,email,password_hash,role,created_at FROM users WHERE tenant_id=? ORDER BY id")
      .bind(tenantId)
      .all<Record>();
    return rows.results.map(map);
  }
  async findByIdInTenant(tenantId: string, userId: string) {
    const row = await this.db
      .prepare("SELECT id,tenant_id,name,email,password_hash,role,created_at FROM users WHERE tenant_id=? AND id=?")
      .bind(tenantId, userId)
      .first<Record>();
    return row ? map(row) : null;
  }
}
