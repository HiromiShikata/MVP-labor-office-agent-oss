import type {
  StripeWebhookEventClaim,
  StripeWebhookEventClaimResult,
  StripeWebhookEventRepository,
} from "../../domain/billing/stripe-webhook-event-repository";
import type { SubscriptionChange, SubscriptionChangeKind } from "../../domain/billing/subscription-change-notifier";

export class D1StripeWebhookEventRepository implements StripeWebhookEventRepository {
  constructor(private readonly db: D1Database) {}

  async claim(eventId: string, claim: StripeWebhookEventClaim): Promise<StripeWebhookEventClaimResult> {
    const result = await this.db
      .prepare(
        `INSERT INTO stripe_webhook_events(event_id,tenant_id,event_type,claimed_at,processed_at) VALUES(?,NULL,?,?,NULL)
         ON CONFLICT(event_id) DO UPDATE SET event_type=excluded.event_type, claimed_at=excluded.claimed_at
         WHERE stripe_webhook_events.processed_at IS NULL AND stripe_webhook_events.claimed_at < ?`,
      )
      .bind(eventId, claim.eventType, claim.claimedAt, claim.staleClaimBeforeIso)
      .run();
    if (result.meta.changes === 1) return "claimed";
    const row = await this.db.prepare("SELECT processed_at FROM stripe_webhook_events WHERE event_id=?").bind(eventId).first<{ processed_at: string | null }>();
    return row?.processed_at ? "processed" : "in-progress";
  }

  async release(eventId: string, claimedAt: string): Promise<void> {
    await this.db.prepare("DELETE FROM stripe_webhook_events WHERE event_id=? AND claimed_at=? AND processed_at IS NULL").bind(eventId, claimedAt).run();
  }

  async findPendingNotification(eventId: string): Promise<SubscriptionChange | null> {
    const row = await this.db
      .prepare("SELECT tenant_id, notification_kind FROM stripe_webhook_events WHERE event_id=? AND notification_kind IS NOT NULL")
      .bind(eventId)
      .first<{ tenant_id: string; notification_kind: SubscriptionChangeKind }>();
    return row === null ? null : { kind: row.notification_kind, tenantId: row.tenant_id };
  }

  async markNotified(eventId: string): Promise<void> {
    await this.db.prepare("UPDATE stripe_webhook_events SET notification_kind=NULL WHERE event_id=?").bind(eventId).run();
  }
}
