import type { StripeCheckoutAttempt, StripeCheckoutAttemptRepository } from "../../domain/billing/stripe-checkout-attempt-repository";

export class D1StripeCheckoutAttemptRepository implements StripeCheckoutAttemptRepository {
  constructor(private readonly db: D1Database) {}

  async reserve(input: { tenantId: string; attemptId: string; nowIso: string; leaseEndsAtIso: string }): Promise<boolean> {
    const result = await this.db
      .prepare(
        `INSERT INTO stripe_checkout_attempts(tenant_id,attempt_id,checkout_url,expires_at) VALUES(?,?,NULL,?)
         ON CONFLICT(tenant_id) DO UPDATE SET attempt_id=excluded.attempt_id, checkout_url=NULL, expires_at=excluded.expires_at
         WHERE stripe_checkout_attempts.expires_at <= ?`,
      )
      .bind(input.tenantId, input.attemptId, input.leaseEndsAtIso, input.nowIso)
      .run();
    return result.meta.changes === 1;
  }

  async findOpen(input: { tenantId: string; nowIso: string }): Promise<StripeCheckoutAttempt | null> {
    const row = await this.db
      .prepare("SELECT attempt_id,checkout_url FROM stripe_checkout_attempts WHERE tenant_id=? AND expires_at > ?")
      .bind(input.tenantId, input.nowIso)
      .first<{ attempt_id: string; checkout_url: string | null }>();
    return row === null ? null : { attemptId: row.attempt_id, checkoutUrl: row.checkout_url };
  }

  async recordUrl(input: { tenantId: string; attemptId: string; checkoutUrl: string; reuseEndsAtIso: string }): Promise<void> {
    await this.db
      .prepare("UPDATE stripe_checkout_attempts SET checkout_url=?, expires_at=? WHERE tenant_id=? AND attempt_id=?")
      .bind(input.checkoutUrl, input.reuseEndsAtIso, input.tenantId, input.attemptId)
      .run();
  }

  async release(input: { tenantId: string; attemptId: string }): Promise<void> {
    await this.db
      .prepare("DELETE FROM stripe_checkout_attempts WHERE tenant_id=? AND attempt_id=? AND checkout_url IS NULL")
      .bind(input.tenantId, input.attemptId)
      .run();
  }
}
