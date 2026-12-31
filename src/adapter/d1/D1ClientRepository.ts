import type { ClientRepository } from "../../domain/usecase/adapter-interface/repository/client-repository";
export class D1ClientRepository implements ClientRepository {
  constructor(private readonly db: D1Database) {}
  async findTenantIdByClientId(clientId: string) {
    return (await this.db.prepare("SELECT tenant_id FROM clients WHERE id=?").bind(clientId).first<{ tenant_id: string | null }>())?.tenant_id ?? null;
  }
}
