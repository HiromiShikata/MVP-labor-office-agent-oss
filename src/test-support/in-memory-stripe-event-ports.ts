import type { StripeSubscriptionEventCommit } from "../domain/billing/stripe-subscription-event-store";
import type { StripeWebhookEventClaim, StripeWebhookEventClaimResult } from "../domain/billing/stripe-webhook-event-repository";
import type { Subscription } from "../domain/billing/subscription";
import type { SubscriptionChange } from "../domain/billing/subscription-change-notifier";

export const inMemoryStripeEventPorts = (
  initial: Subscription | null = null,
  options: { failCommit?: (unit: StripeSubscriptionEventCommit) => boolean } = {},
) => {
  let subscription = initial;
  let contractEndedAt: string | null = null;
  const commits: StripeSubscriptionEventCommit[] = [];
  const contractEndWrites: Array<{ tenantId: string; endedAt: string | null }> = [];
  const claims = new Map<string, { claimedAt: string; processed: boolean }>();
  const pendingNotifications = new Map<string, SubscriptionChange>();
  return {
    get subscription() {
      return subscription;
    },
    get contractEndedAt() {
      return contractEndedAt;
    },
    commits,
    contractEndWrites,
    claims,
    subscriptionRepository: {
      findByTenantId: async (_tenantId: string) => subscription,
      save: async (next: Subscription) => {
        subscription = next;
      },
    },
    processedEvents: {
      claim: async (eventId: string, claim: StripeWebhookEventClaim): Promise<StripeWebhookEventClaimResult> => {
        const current = claims.get(eventId);
        if (current === undefined) {
          claims.set(eventId, { claimedAt: claim.claimedAt, processed: false });
          return "claimed";
        }
        if (current.processed) return "processed";
        if (current.claimedAt < claim.staleClaimBeforeIso) {
          claims.set(eventId, { claimedAt: claim.claimedAt, processed: false });
          return "claimed";
        }
        return "in-progress";
      },
      release: async (eventId: string, claimedAt: string) => {
        const current = claims.get(eventId);
        if (current !== undefined && !current.processed && current.claimedAt === claimedAt) claims.delete(eventId);
      },
      findPendingNotification: async (eventId: string): Promise<SubscriptionChange | null> => pendingNotifications.get(eventId) ?? null,
      markNotified: async (eventId: string) => {
        pendingNotifications.delete(eventId);
      },
    },
    eventStore: {
      commit: async (unit: StripeSubscriptionEventCommit) => {
        if (options.failCommit?.(unit) === true) throw new Error("batch failed");
        commits.push(unit);
        if (unit.subscription !== null) subscription = unit.subscription;
        const contractEnd = (unit as StripeSubscriptionEventCommit & { contractEnd?: { tenantId: string; endedAt: string | null } | null }).contractEnd;
        if (contractEnd !== undefined && contractEnd !== null) {
          contractEndedAt = contractEnd.endedAt;
          contractEndWrites.push(contractEnd);
        }
        claims.set(unit.eventId, { claimedAt: claims.get(unit.eventId)?.claimedAt ?? unit.processedAt, processed: true });
        if (unit.pendingNotification !== null) pendingNotifications.set(unit.eventId, unit.pendingNotification);
      },
    },
  };
};
