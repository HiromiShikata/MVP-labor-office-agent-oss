import type { ClientOption, ClientOptionRepository } from "../../domain/usecase/adapter-interface/repository/client-option-repository";

export class D1ClientOptionRepository implements ClientOptionRepository {
  constructor(private readonly db: D1Database) {}
  async listByTenant(tenantId: string) {
    return (await this.db.prepare("SELECT id,name FROM clients WHERE tenant_id=? ORDER BY name").bind(tenantId).all<ClientOption>()).results;
  }
  async listAssigned(tenantId: string, userId: string) {
    return (
      await this.db
        .prepare("SELECT c.id,c.name FROM clients c JOIN user_clients u ON u.client_id=c.id WHERE c.tenant_id=? AND u.user_id=? ORDER BY c.name")
        .bind(tenantId, userId)
        .all<ClientOption>()
    ).results;
  }
}
