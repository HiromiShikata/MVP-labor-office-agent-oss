import type { Subscription, SubscriptionStatus } from "../../domain/billing/subscription";
import type { SubscriptionRepository } from "../../domain/billing/subscription-repository";

type SubscriptionRow = {
  tenant_id: string;
  stripe_customer_id: string;
  stripe_subscription_id: string;
  status: SubscriptionStatus;
  current_period_start: string;
  current_period_end: string;
  cancel_at_period_end: number;
  updated_at: string;
};

const mapRow = (row: SubscriptionRow): Subscription => ({
  tenantId: row.tenant_id,
  stripeCustomerId: row.stripe_customer_id,
  stripeSubscriptionId: row.stripe_subscription_id,
  status: row.status,
  currentPeriodStart: row.current_period_start,
  currentPeriodEnd: row.current_period_end,
  cancelAtPeriodEnd: row.cancel_at_period_end === 1,
  updatedAt: row.updated_at,
});

export class D1SubscriptionRepository implements SubscriptionRepository {
  constructor(private readonly db: D1Database) {}

  async findByTenantId(tenantId: string | null): Promise<Subscription | null> {
    if (tenantId === null) return null;
    const row = await this.db
      .prepare(
        "SELECT tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at FROM tenant_subscriptions WHERE tenant_id=?",
      )
      .bind(tenantId)
      .first<SubscriptionRow>();
    return row ? mapRow(row) : null;
  }

  async save(subscription: Subscription): Promise<void> {
    await this.statementFor(subscription).run();
  }

  statementFor(subscription: Subscription): D1PreparedStatement {
    return this.db
      .prepare(
        `INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at)
         VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(tenant_id) DO UPDATE SET stripe_customer_id=excluded.stripe_customer_id,stripe_subscription_id=excluded.stripe_subscription_id,status=excluded.status,
         current_period_start=excluded.current_period_start,current_period_end=excluded.current_period_end,cancel_at_period_end=excluded.cancel_at_period_end,updated_at=excluded.updated_at
         WHERE (tenant_subscriptions.stripe_subscription_id=excluded.stripe_subscription_id OR tenant_subscriptions.status NOT IN ('active','past_due'))
           AND tenant_subscriptions.updated_at <= excluded.updated_at`,
      )
      .bind(
        subscription.tenantId,
        subscription.stripeCustomerId,
        subscription.stripeSubscriptionId,
        subscription.status,
        subscription.currentPeriodStart,
        subscription.currentPeriodEnd,
        subscription.cancelAtPeriodEnd ? 1 : 0,
        subscription.updatedAt,
      );
  }
}
