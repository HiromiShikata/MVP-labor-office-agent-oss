import type { SubscriptionChange } from "./subscription-change-notifier";

export type StripeWebhookEventClaim = {
  eventType: string;
  claimedAt: string;
  staleClaimBeforeIso: string;
};

export type StripeWebhookEventClaimResult = "claimed" | "processed" | "in-progress";

export type StripeWebhookEventRepository = {
  claim(eventId: string, claim: StripeWebhookEventClaim): Promise<StripeWebhookEventClaimResult>;
  release(eventId: string, claimedAt: string): Promise<void>;
  findPendingNotification(eventId: string): Promise<SubscriptionChange | null>;
  markNotified(eventId: string): Promise<void>;
};
