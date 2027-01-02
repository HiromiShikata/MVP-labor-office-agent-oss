import type { StripeClient, StripeSubscriptionSnapshot } from "./stripe-client";
import type { StripeContractEnd, StripeSubscriptionEventStore } from "./stripe-subscription-event-store";
import type { StripeWebhookEventRepository } from "./stripe-webhook-event-repository";
import { isSubscriptionStatusEntitled, type Subscription } from "./subscription";
import type { SubscriptionChange, SubscriptionChangeKind, SubscriptionChangeNotifier } from "./subscription-change-notifier";
import type { SubscriptionRepository } from "./subscription-repository";
import type { UnexpectedSubscriptionNotifier } from "./unexpected-subscription-notifier";

export type StripeEventInput = { id: string; type: string } | { id: string; type: string; data: { object: Record<string, unknown> | null } | null };
export type SubscriptionAuditRecord = { tenantId: string; action: string; targetPath: string; status: number; occurredAt: string };
export type StripeSubscriptionEventApplyResult = "applied" | "already-processed" | "in-progress" | "ignored" | "unexpected-subscription";

export type StripeSubscriptionEventApplyInput = {
  event: StripeEventInput;
  subscriptionRepository: SubscriptionRepository;
  stripeClient: Pick<StripeClient, "retrieveSubscription">;
  processedEvents: StripeWebhookEventRepository;
  eventStore: StripeSubscriptionEventStore;
  notifier: SubscriptionChangeNotifier;
  unexpectedSubscriptionNotifier: UnexpectedSubscriptionNotifier;
  now: () => string;
};

const CLAIM_LEASE_SECONDS = 300;
const WEBHOOK_PATH = "/api/stripe/webhook";

const stringOrNull = (value: unknown): string | null => (typeof value === "string" && value.length > 0 ? value : null);

const secondsBefore = (iso: string, seconds: number) => new Date(Date.parse(iso) - seconds * 1000).toISOString();

const subscriptionIdOf = (object: Record<string, unknown> | null): string | null => {
  if (object === null) return null;
  if ("subscription" in object) return stringOrNull(object.subscription);
  const id = stringOrNull(object.id);
  return id?.startsWith("sub_") ? id : null;
};

const eventObjectOf = (event: StripeEventInput): Record<string, unknown> | null => {
  if (!("data" in event) || event.data === null) return null;
  return event.data.object;
};

export const subscriptionChangeKindOf = (previous: Subscription | null, next: StripeSubscriptionSnapshot): SubscriptionChangeKind => {
  if (next.status === "canceled" || next.status === "incomplete_expired") return "ended";
  if (next.status === "unpaid") return "ended";
  if (next.status === "paused") return "stopped";
  if (next.status === "past_due") return "payment_failed";
  const wasEntitled = previous !== null && isSubscriptionStatusEntitled(previous.status);
  if (isSubscriptionStatusEntitled(next.status) && !wasEntitled) return "started";
  if (next.cancelAtPeriodEnd && !(previous?.cancelAtPeriodEnd ?? false)) return "scheduled_cancel";
  return "updated";
};

const contractEndOf = (change: SubscriptionChange, processedAt: string): StripeContractEnd | null => {
  if (change.kind === "stopped") return null;
  if (change.kind === "ended") return { tenantId: change.tenantId, endedAt: processedAt };
  return { tenantId: change.tenantId, endedAt: null };
};

export async function stripeSubscriptionEventApply(input: StripeSubscriptionEventApplyInput): Promise<StripeSubscriptionEventApplyResult> {
  const claimedAt = input.now();
  const claim = await input.processedEvents.claim(input.event.id, {
    eventType: input.event.type,
    claimedAt,
    staleClaimBeforeIso: secondsBefore(claimedAt, CLAIM_LEASE_SECONDS),
  });
  if (claim === "processed") {
    await sendPendingNotification(input);
    return "already-processed";
  }
  if (claim === "in-progress") return "in-progress";
  try {
    return await applyClaimedEvent(input);
  } catch (error) {
    await input.processedEvents.release(input.event.id, claimedAt);
    throw error;
  }
}

async function sendPendingNotification(input: StripeSubscriptionEventApplyInput): Promise<void> {
  const pending = await input.processedEvents.findPendingNotification(input.event.id);
  if (pending === null) return;
  await input.notifier.notify(pending);
  await input.processedEvents.markNotified(input.event.id);
}

async function applyClaimedEvent(input: StripeSubscriptionEventApplyInput): Promise<StripeSubscriptionEventApplyResult> {
  const { event } = input;
  const eventObject = eventObjectOf(event);
  const subscriptionId = subscriptionIdOf(eventObject);
  if (subscriptionId === null) {
    await input.eventStore.commit({
      eventId: event.id,
      eventType: event.type,
      processedAt: input.now(),
      tenantId: null,
      subscription: null,
      audit: null,
      pendingNotification: null,
      contractEnd: null,
    });
    return "ignored";
  }
  const snapshotReadAt = input.now();
  const snapshot = await input.stripeClient.retrieveSubscription(subscriptionId);
  const tenantId = snapshot.tenantId ?? stringOrNull(eventObject?.client_reference_id);
  if (tenantId === null) throw new Error(`Stripe subscription ${snapshot.id} carries no tenant id in metadata or client_reference_id`);
  const previous = await input.subscriptionRepository.findByTenantId(tenantId);
  const processedAt = input.now();
  if (previous !== null && previous.updatedAt > snapshotReadAt) {
    await input.eventStore.commit({
      eventId: event.id,
      eventType: event.type,
      processedAt,
      tenantId,
      subscription: null,
      audit: null,
      pendingNotification: null,
      contractEnd: null,
    });
    return "ignored";
  }
  const isSecondLiveContract =
    previous !== null &&
    previous.stripeSubscriptionId !== snapshot.id &&
    isSubscriptionStatusEntitled(previous.status) &&
    isSubscriptionStatusEntitled(snapshot.status);
  if (isSecondLiveContract) {
    await input.unexpectedSubscriptionNotifier.notifyUnexpectedSubscription({ tenantId, stripeSubscriptionId: snapshot.id });
    await input.eventStore.commit({
      eventId: event.id,
      eventType: event.type,
      processedAt,
      tenantId,
      subscription: null,
      audit: { tenantId, action: "stripe.subscription.unexpected", targetPath: WEBHOOK_PATH, status: 200, occurredAt: processedAt },
      pendingNotification: null,
      contractEnd: null,
    });
    return "unexpected-subscription";
  }
  if (previous !== null && previous.stripeSubscriptionId !== snapshot.id && isSubscriptionStatusEntitled(previous.status)) {
    await input.eventStore.commit({
      eventId: event.id,
      eventType: event.type,
      processedAt,
      tenantId,
      subscription: null,
      audit: null,
      pendingNotification: null,
      contractEnd: null,
    });
    return "ignored";
  }
  const kind = subscriptionChangeKindOf(previous, snapshot);
  const change: SubscriptionChange = { kind, tenantId };
  await input.eventStore.commit({
    eventId: event.id,
    eventType: event.type,
    processedAt,
    tenantId,
    pendingNotification: change,
    contractEnd: contractEndOf(change, processedAt),
    subscription: {
      tenantId,
      stripeCustomerId: snapshot.customerId,
      stripeSubscriptionId: snapshot.id,
      status: snapshot.status,
      currentPeriodStart: snapshot.currentPeriodStart,
      currentPeriodEnd: snapshot.currentPeriodEnd,
      cancelAtPeriodEnd: snapshot.cancelAtPeriodEnd,
      updatedAt: snapshotReadAt,
    },
    audit: { tenantId, action: `stripe.subscription.${kind}`, targetPath: WEBHOOK_PATH, status: 200, occurredAt: processedAt },
  });
  await input.notifier.notify(change);
  await input.processedEvents.markNotified(event.id);
  return "applied";
}
