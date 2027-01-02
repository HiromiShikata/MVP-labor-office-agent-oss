import type { StripeSubscriptionEventCommit, StripeSubscriptionEventStore } from "../../domain/billing/stripe-subscription-event-store";
import { D1SubscriptionRepository } from "./D1SubscriptionRepository";
import { D1WebhookAuditEventRepository } from "./D1WebhookAuditEventRepository";

export class D1StripeSubscriptionEventStore implements StripeSubscriptionEventStore {
  private readonly subscriptions: D1SubscriptionRepository;
  private readonly audits: D1WebhookAuditEventRepository;

  constructor(
    private readonly db: D1Database,
    newId: () => string,
  ) {
    this.subscriptions = new D1SubscriptionRepository(db);
    this.audits = new D1WebhookAuditEventRepository(db, newId);
  }

  async commit(unit: StripeSubscriptionEventCommit): Promise<void> {
    const statements: D1PreparedStatement[] = [];
    if (unit.audit !== null) {
      const actorUserId = await this.audits.ownerIdOf(unit.audit.tenantId);
      statements.push(this.audits.statementFor(unit.audit, actorUserId));
    }
    if (unit.subscription !== null) {
      statements.push(this.subscriptions.statementFor(unit.subscription));
      statements.push(this.db.prepare("DELETE FROM stripe_checkout_attempts WHERE tenant_id=?").bind(unit.subscription.tenantId));
    }
    if (unit.contractEnd !== null) {
      statements.push(
        unit.contractEnd.endedAt === null
          ? this.db.prepare("UPDATE tenants SET contract_ended_at=NULL WHERE id=?").bind(unit.contractEnd.tenantId)
          : this.db
              .prepare("UPDATE tenants SET contract_ended_at=COALESCE(contract_ended_at,?) WHERE id=?")
              .bind(unit.contractEnd.endedAt, unit.contractEnd.tenantId),
      );
    }
    statements.push(
      this.db
        .prepare(
          `INSERT INTO stripe_webhook_events(event_id,tenant_id,event_type,claimed_at,processed_at,notification_kind) VALUES(?,?,?,?,?,?)
           ON CONFLICT(event_id) DO UPDATE SET tenant_id=excluded.tenant_id, processed_at=excluded.processed_at, notification_kind=excluded.notification_kind
           WHERE stripe_webhook_events.processed_at IS NULL`,
        )
        .bind(unit.eventId, unit.tenantId, unit.eventType, unit.processedAt, unit.processedAt, unit.pendingNotification?.kind ?? null),
    );
    await this.db.batch(statements);
  }
}
