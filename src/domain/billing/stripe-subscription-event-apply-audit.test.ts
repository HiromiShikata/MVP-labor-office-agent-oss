import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../../test-support/in-memory-stripe-event-ports";
import type { StripeSubscriptionSnapshot } from "./stripe-client";
import { type SubscriptionAuditRecord, stripeSubscriptionEventApply } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";
import { type SubscriptionChangeKind, subscriptionChangeNotifierWithContractEnd } from "./subscription-change-notifier";

const nowIso = "2026-12-28T00:00:00.000Z";
const snapshot = (overrides: Partial<StripeSubscriptionSnapshot> = {}): StripeSubscriptionSnapshot => ({
  id: "sub_a",
  customerId: "cus_a",
  status: "active",
  tenantId: "tenant-a",
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  ...overrides,
});
const previousSubscription = (status: Subscription["status"]): Subscription => ({
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status,
  currentPeriodStart: "2026-11-01T00:00:00.000Z",
  currentPeriodEnd: "2026-12-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  updatedAt: "2026-11-01T00:00:00.000Z",
});
const applyDeps = (ports: ReturnType<typeof inMemoryStripeEventPorts>, next: StripeSubscriptionSnapshot) => ({
  subscriptionRepository: ports.subscriptionRepository,
  stripeClient: { retrieveSubscription: async () => next },
  processedEvents: ports.processedEvents,
  eventStore: ports.eventStore,
  contractEndNotifier: { notify: async () => {} },
  notifier: { notify: async () => {} },
  unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
  now: () => nowIso,
});
const auditsOf = (ports: ReturnType<typeof inMemoryStripeEventPorts>): SubscriptionAuditRecord[] =>
  ports.commits.flatMap((commit) => (commit.audit === null ? [] : [commit.audit]));
const subscriptionEvent = (id: string) => ({ id, type: "customer.subscription.updated", data: { object: { id: "sub_a", customer: "cus_a" } } });

describe("stripeSubscriptionEventApply audit records", () => {
  it.each<[string, Subscription | null, StripeSubscriptionSnapshot, SubscriptionChangeKind]>([
    ["a new paid subscription", null, snapshot(), "started"],
    ["a payment failure", previousSubscription("active"), snapshot({ status: "past_due" }), "payment_failed"],
    ["a scheduled cancellation", previousSubscription("active"), snapshot({ cancelAtPeriodEnd: true }), "scheduled_cancel"],
    ["an unpaid subscription", previousSubscription("past_due"), snapshot({ status: "unpaid" }), "ended"],
    ["a deleted subscription", previousSubscription("active"), snapshot({ status: "canceled" }), "ended"],
  ])("records one audit event for %s as stripe.subscription.%s", async (_label, previous, next, kind) => {
    const ports = inMemoryStripeEventPorts(previous);
    await stripeSubscriptionEventApply({ event: subscriptionEvent("evt_1"), ...applyDeps(ports, next) });
    expect(auditsOf(ports)).toEqual([
      { tenantId: "tenant-a", action: `stripe.subscription.${kind}`, targetPath: "/api/stripe/webhook", status: 200, occurredAt: nowIso },
    ]);
  });

  it("records no second audit event for a redelivered event", async () => {
    const ports = inMemoryStripeEventPorts(null);
    await stripeSubscriptionEventApply({ event: subscriptionEvent("evt_1"), ...applyDeps(ports, snapshot()) });
    await stripeSubscriptionEventApply({ event: subscriptionEvent("evt_1"), ...applyDeps(ports, snapshot()) });
    expect(auditsOf(ports)).toHaveLength(1);
  });

  it("uses ended for both the unpaid audit action and notification kind", async () => {
    const notifications: Array<{ kind: SubscriptionChangeKind; tenantId: string }> = [];
    let markEndedCalls = 0;
    const ports = inMemoryStripeEventPorts(previousSubscription("past_due"));
    await stripeSubscriptionEventApply({
      event: subscriptionEvent("evt_unpaid"),
      ...applyDeps(ports, snapshot({ status: "unpaid" })),
      notifier: { notify: async (change: { kind: SubscriptionChangeKind; tenantId: string }) => void notifications.push(change) },
      contractEndNotifier: subscriptionChangeNotifierWithContractEnd({
        tenantContractRepository: {
          markEnded: async () => {
            markEndedCalls += 1;
          },
          clearEnded: async () => {},
        },
        notifier: { notify: async () => {} },
        nowIso: () => nowIso,
      }),
    });

    const audits = auditsOf(ports);
    expect(audits[0]?.action).toBe("stripe.subscription.ended");
    expect(notifications).toEqual([{ kind: "ended", tenantId: "tenant-a" }]);
    expect(markEndedCalls).toBe(1);
    expect(audits[0]?.action.replace("stripe.subscription.", "")).toBe(notifications[0]?.kind);
  });

  it("leaves the event unprocessed when the audit record cannot be written", async () => {
    const ports = inMemoryStripeEventPorts(null, { failCommit: () => true });
    await expect(stripeSubscriptionEventApply({ event: subscriptionEvent("evt_2"), ...applyDeps(ports, snapshot()) })).rejects.toThrow("batch failed");
    expect(ports.claims.has("evt_2")).toBe(false);
    expect(auditsOf(ports)).toEqual([]);
  });

  it("records no audit event for an event that refers to no subscription", async () => {
    const ports = inMemoryStripeEventPorts(null);
    await expect(stripeSubscriptionEventApply({ event: { id: "evt_3", type: "customer.created" }, ...applyDeps(ports, snapshot()) })).resolves.toBe("ignored");
    expect(auditsOf(ports)).toEqual([]);
    expect(ports.claims.get("evt_3")?.processed).toBe(true);
  });
});
