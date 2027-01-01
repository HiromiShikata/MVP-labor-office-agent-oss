import type { SubscriptionAuditRecord } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";
import type { SubscriptionChange } from "./subscription-change-notifier";

export type StripeSubscriptionEventCommit = {
  eventId: string;
  eventType: string;
  processedAt: string;
  tenantId: string | null;
  subscription: Subscription | null;
  audit: SubscriptionAuditRecord | null;
  pendingNotification: SubscriptionChange | null;
  contractEnd: StripeContractEnd | null;
};

export type StripeContractEnd = { tenantId: string; endedAt: string | null };

export type StripeSubscriptionEventStore = {
  commit(unit: StripeSubscriptionEventCommit): Promise<void>;
};
