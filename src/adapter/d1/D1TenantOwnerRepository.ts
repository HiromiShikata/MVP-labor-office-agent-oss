import type { TenantOwnerRepository } from "../../domain/usecase/adapter-interface/repository/tenant-owner-repository";

export class D1TenantOwnerRepository implements TenantOwnerRepository {
  constructor(private readonly db: D1Database) {}
  async replaceOwner(input: Parameters<TenantOwnerRepository["replaceOwner"]>[0]) {
    const demote = this.db.prepare("UPDATE users SET role=NULL WHERE tenant_id=? AND role='Owner'").bind(input.tenantId);
    const promote = input.newUser
      ? this.db
          .prepare("INSERT INTO users(id,tenant_id,name,email,password_hash,role,created_at) VALUES(?,?,?,?,?,'Owner',?)")
          .bind(input.newUser.id, input.tenantId, input.ownerName, input.ownerEmail, input.newUser.passwordHash, input.newUser.createdAt)
      : this.db.prepare("UPDATE users SET role='Owner', name=? WHERE tenant_id=? AND id=?").bind(input.ownerName, input.tenantId, input.existingUserId);
    await this.db.batch([demote, promote]);
  }
}
