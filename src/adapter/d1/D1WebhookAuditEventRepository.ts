import type { SubscriptionAuditRecord } from "../../domain/billing/stripe-subscription-event-apply";
import { D1AuditEventRepository } from "./D1AuditEventRepository";

export class D1WebhookAuditEventRepository {
  constructor(
    private readonly db: D1Database,
    private readonly newId: () => string,
  ) {}

  async ownerIdOf(tenantId: string): Promise<string> {
    const owner = await this.db
      .prepare("SELECT id FROM users WHERE tenant_id=? AND role='Owner' ORDER BY created_at, id LIMIT 1")
      .bind(tenantId)
      .first<{ id: string }>();
    if (owner === null) throw new Error(`Tenant ${tenantId} has no Owner to attribute the Stripe audit event to`);
    return owner.id;
  }

  async save(record: SubscriptionAuditRecord): Promise<void> {
    const actorUserId = await this.ownerIdOf(record.tenantId);
    await new D1AuditEventRepository(this.db).create({
      id: this.newId(),
      tenantId: record.tenantId,
      actorUserId,
      action: record.action,
      targetPath: record.targetPath,
      status: record.status,
      occurredAt: record.occurredAt,
    });
  }

  statementFor(record: SubscriptionAuditRecord, actorUserId: string): D1PreparedStatement {
    return this.db
      .prepare("INSERT INTO audit_events(id,tenant_id,actor_user_id,action,target_path,status,occurred_at) VALUES(?,?,?,?,?,?,?)")
      .bind(this.newId(), record.tenantId, actorUserId, record.action, record.targetPath, record.status, record.occurredAt);
  }
}
