import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../../test-support/in-memory-stripe-event-ports";
import type { StripeSubscriptionSnapshot } from "./stripe-client";
import { stripeSubscriptionEventApply } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";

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

describe("stripeSubscriptionEventApply with out-of-order snapshots", () => {
  it("does not apply a snapshot read before the stored snapshot, and records the event as ignored", async () => {
    const ports = inMemoryStripeEventPorts(storedSubscription({ status: "canceled", updatedAt: "2026-12-29T00:00:00.000Z" }));
    const notified: string[] = [];
    const result = await stripeSubscriptionEventApply({
      event: { id: "evt_old", type: "invoice.paid", data: { object: { id: "sub_a", customer: "cus_a" } } },
      subscriptionRepository: ports.subscriptionRepository,
      stripeClient: { retrieveSubscription: async () => snapshot({ status: "active" }) },
      processedEvents: ports.processedEvents,
      eventStore: ports.eventStore,
      contractEndNotifier: { notify: async () => {} },
      notifier: { notify: async (change) => void notified.push(change.kind) },
      unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
      now: () => "2026-12-28T00:00:00.000Z",
    });

    expect(result).toBe("ignored");
    expect(ports.commits).toHaveLength(1);
    expect(ports.commits[0]?.subscription).toBeNull();
    expect(ports.subscription?.status).toBe("canceled");
    expect(notified).toEqual([]);
  });
});
