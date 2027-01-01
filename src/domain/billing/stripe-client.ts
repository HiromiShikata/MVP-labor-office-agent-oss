import type { SubscriptionStatus } from "./subscription";

export type StripeSubscriptionSnapshot = {
  id: string;
  customerId: string;
  status: SubscriptionStatus;
  tenantId: string | null;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
};

export type StripeClient = {
  createCheckoutSession(input: { tenantId: string; priceId: string; successUrl: string; cancelUrl: string; idempotencyKey: string }): Promise<{ url: string }>;
  createBillingPortalSession(input: { stripeCustomerId: string; returnUrl: string }): Promise<{ url: string }>;
  retrieveSubscription(subscriptionId: string): Promise<StripeSubscriptionSnapshot>;
};
