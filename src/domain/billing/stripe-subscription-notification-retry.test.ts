import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../../test-support/in-memory-stripe-event-ports";
import type { StripeSubscriptionSnapshot } from "./stripe-client";
import { stripeSubscriptionEventApply } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";
import type { SubscriptionChange } from "./subscription-change-notifier";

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
const event = (type: string, overrides: Record<string, unknown> = {}) => ({
  id: `evt_${type}`,
  type,
  data: { object: { id: "sub_a", customer: "cus_a", ...overrides } },
});
const storedSubscription = (overrides: Partial<Subscription> = {}): Subscription => ({
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status: "active",
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  updatedAt: "2026-12-27T00:00:00.000Z",
  ...overrides,
});

describe("stripeSubscriptionEventApply notification delivery", () => {
  it("sends a change notification again on redelivery after its first send failed, and never once it was sent", async () => {
    const ports = inMemoryStripeEventPorts(null);
    const delivered: SubscriptionChange[] = [];
    let sendCount = 0;
    const applyDeps = {
      subscriptionRepository: ports.subscriptionRepository,
      stripeClient: { retrieveSubscription: async () => snapshot() },
      processedEvents: ports.processedEvents,
      eventStore: ports.eventStore,
      contractEndNotifier: { notify: async () => {} },
      notifier: {
        notify: async (change: SubscriptionChange) => {
          sendCount += 1;
          if (sendCount === 1) throw new Error("mail provider unavailable");
          delivered.push(change);
        },
      },
      unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
      now: () => "2026-12-28T00:00:00.000Z",
    };
    const paid = {
      id: "evt_checkout.session.completed",
      type: "checkout.session.completed",
      data: { object: { id: "sub_a", customer: "cus_a", client_reference_id: "tenant-a" } },
    };

    await expect(stripeSubscriptionEventApply({ event: paid, ...applyDeps })).rejects.toThrow("mail provider unavailable");
    expect(ports.commits).toHaveLength(1);
    expect(delivered).toEqual([]);

    await expect(stripeSubscriptionEventApply({ event: paid, ...applyDeps })).resolves.toBe("already-processed");
    expect(delivered).toEqual([{ kind: "started", tenantId: "tenant-a" }]);
    expect(ports.commits).toHaveLength(1);

    await expect(stripeSubscriptionEventApply({ event: paid, ...applyDeps })).resolves.toBe("already-processed");
    expect(delivered).toHaveLength(1);
  });

  it("does not send a change notification for a change whose save failed", async () => {
    const ports = inMemoryStripeEventPorts(storedSubscription({ status: "active" }), { failCommit: () => true });
    const sent: SubscriptionChange[] = [];
    await expect(
      stripeSubscriptionEventApply({
        event: event("invoice.payment_failed"),
        subscriptionRepository: ports.subscriptionRepository,
        stripeClient: { retrieveSubscription: async () => snapshot({ status: "past_due" }) },
        processedEvents: ports.processedEvents,
        eventStore: ports.eventStore,
        contractEndNotifier: { notify: async () => {} },
        notifier: {
          notify: async (change: SubscriptionChange) => {
            sent.push(change);
          },
        },
        unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
        now: () => "2026-12-28T00:00:00.000Z",
      }),
    ).rejects.toThrow("batch failed");
    expect(sent).toEqual([]);
  });

  it("gives an unpaid contract the same kind in its audit event and its change notification", async () => {
    const ports = inMemoryStripeEventPorts(storedSubscription({ status: "active" }));
    const sent: SubscriptionChange[] = [];
    await stripeSubscriptionEventApply({
      event: event("customer.subscription.updated"),
      subscriptionRepository: ports.subscriptionRepository,
      stripeClient: { retrieveSubscription: async () => snapshot({ status: "unpaid" }) },
      processedEvents: ports.processedEvents,
      eventStore: ports.eventStore,
      contractEndNotifier: { notify: async () => {} },
      notifier: {
        notify: async (change: SubscriptionChange) => {
          sent.push(change);
        },
      },
      unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
      now: () => "2026-12-28T00:00:00.000Z",
    });
    expect(sent).toEqual([{ kind: "ended", tenantId: "tenant-a" }]);
    expect(ports.commits[0]?.audit?.action).toBe("stripe.subscription.ended");
  });
});
