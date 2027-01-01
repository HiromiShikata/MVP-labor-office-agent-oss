import { describe, expect, it } from "vitest";
import { inMemoryStripeEventPorts } from "../../test-support/in-memory-stripe-event-ports";
import { tenantSubscriptionDenial } from "../../worker/tenant-subscription-gate";
import type { StripeSubscriptionSnapshot } from "./stripe-client";
import { stripeSubscriptionEventApply } from "./stripe-subscription-event-apply";
import type { Subscription } from "./subscription";
import { subscriptionChangeNotifierWithContractEnd } from "./subscription-change-notifier";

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
const deps = (ports: ReturnType<typeof inMemoryStripeEventPorts>, overrides: Partial<Parameters<typeof stripeSubscriptionEventApply>[0]> = {}) => ({
  subscriptionRepository: ports.subscriptionRepository,
  stripeClient: { retrieveSubscription: async () => snapshot() },
  processedEvents: ports.processedEvents,
  eventStore: ports.eventStore,
  contractEndNotifier: { notify: async () => {} },
  notifier: { notify: async () => {} },
  unexpectedSubscriptionNotifier: { notifyUnexpectedSubscription: async () => {} },
  now: () => "2026-12-28T00:00:00.000Z",
  ...overrides,
});
const savedStatuses = (ports: ReturnType<typeof inMemoryStripeEventPorts>) =>
  ports.commits.flatMap((commit) => (commit.subscription === null ? [] : [commit.subscription]));

describe("stripeSubscriptionEventApply", () => {
  it("applies a duplicate event only once", async () => {
    const ports = inMemoryStripeEventPorts(null);
    let retrievals = 0;
    const applyDeps = deps(ports, {
      stripeClient: {
        retrieveSubscription: async () => {
          retrievals += 1;
          return snapshot();
        },
      },
    });
    await stripeSubscriptionEventApply({ event: event("paid"), ...applyDeps });
    await stripeSubscriptionEventApply({ event: event("paid"), ...applyDeps });
    expect(retrievals).toBe(1);
    expect(savedStatuses(ports)).toHaveLength(1);
  });

  it("refreshes Stripe state so reversed notification order ends at current Stripe state", async () => {
    const ports = inMemoryStripeEventPorts(null);
    let current = snapshot({ status: "canceled", cancelAtPeriodEnd: false });
    const applyDeps = deps(ports, { stripeClient: { retrieveSubscription: async () => current } });
    current = snapshot({ status: "active" });
    await stripeSubscriptionEventApply({ event: event("deleted"), ...applyDeps });
    current = snapshot({ status: "canceled" });
    await stripeSubscriptionEventApply({ event: event("updated"), ...applyDeps });
    expect(savedStatuses(ports).at(-1)?.status).toBe("canceled");
  });

  it("keeps the active re-subscription when a canceled subscription is delivered late", async () => {
    const ports = inMemoryStripeEventPorts(null);
    const stripeSubscriptions = new Map([
      ["sub_new", snapshot({ id: "sub_new", customerId: "cus_new", status: "active" })],
      ["sub_old", snapshot({ id: "sub_old", customerId: "cus_old", status: "canceled" })],
    ]);
    const retrievedIds: string[] = [];
    const applyDeps = deps(ports, {
      stripeClient: {
        retrieveSubscription: async (subscriptionId: string) => {
          retrievedIds.push(subscriptionId);
          const retrieved = stripeSubscriptions.get(subscriptionId);
          if (retrieved === undefined) throw new Error(`unexpected subscription id: ${subscriptionId}`);
          return retrieved;
        },
      },
    });

    await stripeSubscriptionEventApply({
      event: { id: "evt_new", type: "checkout.session.completed", data: { object: { id: "sub_new", customer: "cus_new", client_reference_id: "tenant-a" } } },
      ...applyDeps,
    });
    await stripeSubscriptionEventApply({
      event: { id: "evt_old", type: "customer.subscription.deleted", data: { object: { id: "sub_old", customer: "cus_old" } } },
      ...applyDeps,
    });

    expect(retrievedIds).toEqual(["sub_new", "sub_old"]);
    expect(savedStatuses(ports).at(-1)).toMatchObject({ stripeSubscriptionId: "sub_new", status: "active" });
    const denial = await tenantSubscriptionDenial({
      path: "/api/procedures",
      env: { TENANT_AUTH_ENABLED: "true" },
      user: { id: "user-a", tenantId: "tenant-a", email: "user@example.test", role: null, createdAt: "2026-12-01T00:00:00.000Z" },
      subscriptionRepository: ports.subscriptionRepository,
    });
    expect(denial).toBeNull();
  });

  it.each(["active", "past_due"] as const)("clears an existing contract end when a %s subscription is redelivered", async (status) => {
    const ports = inMemoryStripeEventPorts(storedSubscription({ status }));
    let contractEndedAt: string | null = "2026-12-27T00:00:00.000Z";
    const clearEndedCalls: string[] = [];
    const notifier = subscriptionChangeNotifierWithContractEnd({
      tenantContractRepository: {
        markEnded: async () => {},
        clearEnded: async (tenantId) => {
          clearEndedCalls.push(tenantId);
          contractEndedAt = null;
        },
      },
      notifier: { notify: async () => {} },
      nowIso: () => "2026-12-28T00:00:00.000Z",
    });

    await stripeSubscriptionEventApply({
      event: event("updated"),
      ...deps(ports, { stripeClient: { retrieveSubscription: async () => snapshot({ status }) }, contractEndNotifier: notifier }),
    });

    expect(clearEndedCalls).toEqual(["tenant-a"]);
    expect(contractEndedAt).toBeNull();
  });

  it("does not record a contract end for an entitled subscription with no contract end", async () => {
    const ports = inMemoryStripeEventPorts(storedSubscription());
    let markEndedCalls = 0;
    const notifier = subscriptionChangeNotifierWithContractEnd({
      tenantContractRepository: {
        markEnded: async () => {
          markEndedCalls += 1;
        },
        clearEnded: async () => {},
      },
      notifier: { notify: async () => {} },
      nowIso: () => "2026-12-28T00:00:00.000Z",
    });
    await stripeSubscriptionEventApply({
      event: event("updated"),
      ...deps(ports, { stripeClient: { retrieveSubscription: async () => snapshot({ status: "active" }) }, contractEndNotifier: notifier }),
    });

    expect(markEndedCalls).toBe(0);
  });

  it("does not mark an event processed when retrieval fails", async () => {
    const ports = inMemoryStripeEventPorts(null);
    const applyDeps = deps(ports, {
      stripeClient: {
        retrieveSubscription: async () => {
          throw new Error("stripe unavailable");
        },
      },
    });
    await expect(stripeSubscriptionEventApply({ event: event("paid"), ...applyDeps })).rejects.toThrow("stripe unavailable");
    expect(ports.claims.has("evt_paid")).toBe(false);
  });

  it("does not mark an event processed when saving fails", async () => {
    const ports = inMemoryStripeEventPorts(null, { failCommit: () => true });
    await expect(stripeSubscriptionEventApply({ event: event("paid"), ...deps(ports) })).rejects.toThrow("batch failed");
    expect(ports.claims.has("evt_paid")).toBe(false);
  });

  it("keeps contract end unchanged on a failed commit and writes it once after redelivery", async () => {
    let failNextCommit = true;
    const ports = inMemoryStripeEventPorts(null, { failCommit: () => failNextCommit });
    const applyDeps = deps(ports, {
      stripeClient: { retrieveSubscription: async () => snapshot({ status: "unpaid" }) },
      eventStore: {
        commit: async (unit) => {
          if (failNextCommit) {
            failNextCommit = false;
            throw new Error("batch failed");
          }
          await ports.eventStore.commit(unit);
        },
      },
    });

    await expect(stripeSubscriptionEventApply({ event: event("payment_failed"), ...applyDeps })).rejects.toThrow("batch failed");
    expect(ports.contractEndedAt).toBeNull();
    expect(ports.claims.has("evt_payment_failed")).toBe(false);

    await stripeSubscriptionEventApply({ event: event("payment_failed"), ...applyDeps });
    expect(ports.contractEndedAt).toBe("2026-12-28T00:00:00.000Z");
    expect(ports.contractEndWrites).toEqual([{ tenantId: "tenant-a", endedAt: "2026-12-28T00:00:00.000Z" }]);
  });

  it.each([
    ["checkout.session.completed", "started", { status: "active", previous: null }],
    ["invoice.payment_failed", "payment_failed", { status: "past_due", previous: "active" }],
    ["customer.subscription.updated", "scheduled_cancel", { status: "active", cancelAtPeriodEnd: true, previous: "active" }],
    ["customer.subscription.deleted", "ended", { status: "canceled", previous: "active" }],
    ["customer.subscription.updated", "updated", { status: "active", previous: "active", currentPeriodEnd: "2027-02-01T00:00:00.000Z" }],
  ] as const)("notifies the %s change as %s", async (type, kind, values) => {
    const { previous, ...fields } = values;
    const ports = inMemoryStripeEventPorts(previous === null ? null : storedSubscription({ status: previous }));
    const changes: Array<{ kind: string; tenantId: string }> = [];
    await stripeSubscriptionEventApply({
      event: event(type, type === "checkout.session.completed" ? { client_reference_id: "tenant-a" } : {}),
      ...deps(ports, {
        stripeClient: { retrieveSubscription: async () => snapshot(fields) },
        notifier: {
          notify: async (change: { kind: string; tenantId: string }) => {
            changes.push(change);
          },
        },
      }),
    });
    expect(changes).toContainEqual({ kind, tenantId: "tenant-a" });
  });

  it("uses checkout client_reference_id when snapshot metadata has no tenant id", async () => {
    const ports = inMemoryStripeEventPorts(null);
    const changes: Array<{ tenantId: string }> = [];
    await stripeSubscriptionEventApply({
      event: event("completed", { client_reference_id: "tenant-from-client-reference" }),
      ...deps(ports, {
        stripeClient: { retrieveSubscription: async () => snapshot({ tenantId: null }) },
        notifier: {
          notify: async (change: { tenantId: string }) => {
            changes.push(change);
          },
        },
      }),
    });
    expect(changes[0]?.tenantId).toBe("tenant-from-client-reference");
  });

  it("rejects an event without a tenant id in either source", async () => {
    const ports = inMemoryStripeEventPorts(null);
    await expect(
      stripeSubscriptionEventApply({
        event: event("paid"),
        ...deps(ports, { stripeClient: { retrieveSubscription: async () => snapshot({ tenantId: null }) } }),
      }),
    ).rejects.toThrow();
  });
});
