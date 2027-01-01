import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../../test-support/in-memory-stripe-event-ports";
import type { StripeSubscriptionSnapshot } from "./stripe-client";
import { stripeSubscriptionEventApply } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";

const snapshot = (overrides: Partial<StripeSubscriptionSnapshot> = {}): StripeSubscriptionSnapshot => ({
  id: "sub_a",
  customerId: "cus_a",
  status: "active" as const,
  tenantId: "tenant-a",
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  ...overrides,
});
const event = (id: string, type: string, object: Record<string, unknown>) => ({ id, type, data: { object } });

const deps = (ports: ReturnType<typeof inMemoryStripeEventPorts>, retrieve: () => Promise<StripeSubscriptionSnapshot>) => {
  const notifications: unknown[] = [];
  const unexpected: unknown[] = [];
  const input = {
    subscriptionRepository: ports.subscriptionRepository,
    stripeClient: { retrieveSubscription: retrieve },
    processedEvents: ports.processedEvents,
    eventStore: ports.eventStore,
    contractEndNotifier: { notify: async () => {} },
    notifier: { notify: async (change: unknown) => void notifications.push(change) },
    unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async (change: unknown) => void unexpected.push(change) },
    now: () => "2026-12-29T00:00:00.000Z",
  };
  return { input, notifications, unexpected };
};

describe("stripeSubscriptionEventApply with a claim on each event", () => {
  it("applies one simultaneous delivery of the same event and records one notice and one commit", async () => {
    const ports = inMemoryStripeEventPorts(null);
    let retrievals = 0;
    const { input, notifications } = deps(ports, async () => {
      retrievals += 1;
      return snapshot();
    });
    const delivered = event("evt_1", "checkout.session.completed", { id: "sub_a", customer: "cus_a", client_reference_id: "tenant-a" });
    const results = await Promise.all([
      stripeSubscriptionEventApply({ ...input, event: delivered }),
      stripeSubscriptionEventApply({ ...input, event: delivered }),
    ]);
    expect(results.filter((result) => result === "applied")).toHaveLength(1);
    expect(results.filter((result) => result === "in-progress")).toHaveLength(1);
    expect(retrievals).toBe(1);
    expect(notifications).toHaveLength(1);
    expect(ports.commits).toHaveLength(1);
  });

  it("answers a redelivery that arrives while the first delivery is still being applied as in progress, not as processed", async () => {
    const ports = inMemoryStripeEventPorts(null);
    let releaseRetrieval: () => void = () => {};
    const retrievalGate = new Promise<void>((resolve) => {
      releaseRetrieval = resolve;
    });
    const { input } = deps(ports, async () => {
      await retrievalGate;
      return snapshot();
    });
    const delivered = event("evt_gate", "invoice.paid", { id: "sub_a", customer: "cus_a" });
    const first = stripeSubscriptionEventApply({ ...input, event: delivered });
    const second = await stripeSubscriptionEventApply({ ...input, event: delivered });
    expect(second).toBe("in-progress");
    releaseRetrieval();
    expect(await first).toBe("applied");
    expect(await stripeSubscriptionEventApply({ ...input, event: delivered })).toBe("already-processed");
  });

  it("releases the claim when the batch fails so the Stripe redelivery is applied", async () => {
    const failing = inMemoryStripeEventPorts(null, { failCommit: () => true });
    const { input } = deps(failing, async () => snapshot());
    const delivered = event("evt_2", "invoice.paid", { id: "sub_a", customer: "cus_a" });
    await expect(stripeSubscriptionEventApply({ ...input, event: delivered })).rejects.toThrow("batch failed");
    expect(failing.claims.has("evt_2")).toBe(false);

    const recovered = inMemoryStripeEventPorts(null);
    const { input: retry } = deps(recovered, async () => snapshot());
    expect(await stripeSubscriptionEventApply({ ...retry, event: delivered })).toBe("applied");
    expect(recovered.subscription?.stripeSubscriptionId).toBe("sub_a");
  });

  it("does not notify a change whose batch failed, so nothing is reported for an event that will be redelivered", async () => {
    const failing = inMemoryStripeEventPorts(null, { failCommit: () => true });
    const { input, notifications } = deps(failing, async () => snapshot());
    const delivered = event("evt_5", "checkout.session.completed", { id: "sub_a", customer: "cus_a", client_reference_id: "tenant-a" });
    await expect(stripeSubscriptionEventApply({ ...input, event: delivered })).rejects.toThrow("batch failed");
    expect(notifications).toEqual([]);
  });

  it("reports a second live contract to the caller and keeps the first one", async () => {
    const first: Subscription = {
      tenantId: "tenant-a",
      stripeCustomerId: "cus_a",
      stripeSubscriptionId: "sub_a",
      status: "active",
      currentPeriodStart: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    const ports = inMemoryStripeEventPorts(first);
    const { input, unexpected, notifications } = deps(ports, async () => snapshot({ id: "sub_b", customerId: "cus_b", status: "active" }));
    const result = await stripeSubscriptionEventApply({
      ...input,
      event: event("evt_3", "checkout.session.completed", { id: "sub_b", customer: "cus_b", client_reference_id: "tenant-a" }),
    });
    expect(result).toBe("unexpected-subscription");
    expect(unexpected).toEqual([{ tenantId: "tenant-a", stripeSubscriptionId: "sub_b" }]);
    expect(notifications).toEqual([]);
    expect(ports.subscription?.stripeSubscriptionId).toBe("sub_a");
    expect(ports.commits.at(-1)?.audit?.action).toBe("stripe.subscription.unexpected");
  });

  it("ignores a late cancellation of the earlier subscription without reporting a second contract", async () => {
    const current: Subscription = {
      tenantId: "tenant-a",
      stripeCustomerId: "cus_new",
      stripeSubscriptionId: "sub_new",
      status: "active",
      currentPeriodStart: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: "2027-01-01T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      updatedAt: "2026-12-01T00:00:00.000Z",
    };
    const ports = inMemoryStripeEventPorts(current);
    const { input, unexpected } = deps(ports, async () => snapshot({ id: "sub_old", customerId: "cus_old", status: "canceled" }));
    expect(await stripeSubscriptionEventApply({ ...input, event: event("evt_4", "customer.subscription.deleted", { id: "sub_old" }) })).toBe("ignored");
    expect(unexpected).toEqual([]);
    expect(ports.subscription?.stripeSubscriptionId).toBe("sub_new");
  });
});
