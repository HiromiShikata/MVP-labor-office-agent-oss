export type UnexpectedSubscription = { tenantId: string; stripeSubscriptionId: string };

export type UnexpectedSubscriptionNotifier = {
  notifyUnexpectedSubscription(change: UnexpectedSubscription): Promise<void>;
};
