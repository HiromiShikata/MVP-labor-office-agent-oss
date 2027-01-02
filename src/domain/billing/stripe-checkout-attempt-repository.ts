export type StripeCheckoutAttempt = { attemptId: string; checkoutUrl: string | null };

export type StripeCheckoutAttemptRepository = {
  reserve(input: { tenantId: string; attemptId: string; nowIso: string; leaseEndsAtIso: string }): Promise<boolean>;
  findOpen(input: { tenantId: string; nowIso: string }): Promise<StripeCheckoutAttempt | null>;
  recordUrl(input: { tenantId: string; attemptId: string; checkoutUrl: string; reuseEndsAtIso: string }): Promise<void>;
  release(input: { tenantId: string; attemptId: string }): Promise<void>;
};
