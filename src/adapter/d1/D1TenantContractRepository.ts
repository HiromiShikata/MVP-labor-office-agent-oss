import type { TenantContractRepository } from "../../domain/billing/subscription-change-notifier";

export class D1TenantContractRepository implements TenantContractRepository {
  constructor(private readonly db: D1Database) {}

  async findContractEndedAt(tenantId: string): Promise<string | null> {
    const row = await this.db.prepare("SELECT contract_ended_at FROM tenants WHERE id=?").bind(tenantId).first<{ contract_ended_at: string | null }>();
    return row?.contract_ended_at ?? null;
  }
}
