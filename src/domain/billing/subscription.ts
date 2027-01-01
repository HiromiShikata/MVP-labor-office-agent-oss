export const SUBSCRIPTION_STATUSES = ["incomplete", "incomplete_expired", "trialing", "active", "past_due", "canceled", "unpaid", "paused"] as const;
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];

export type Subscription = {
  tenantId: string;
  stripeCustomerId: string;
  stripeSubscriptionId: string;
  status: SubscriptionStatus;
  currentPeriodStart: string;
  currentPeriodEnd: string;
  cancelAtPeriodEnd: boolean;
  updatedAt: string;
};

const ENTITLED_STATUSES: readonly SubscriptionStatus[] = ["active", "past_due"];

export const isSubscriptionStatusEntitled = (status: SubscriptionStatus) => ENTITLED_STATUSES.includes(status);

export const isTenantEntitled = (subscription: Subscription | null) => subscription !== null && isSubscriptionStatusEntitled(subscription.status);
