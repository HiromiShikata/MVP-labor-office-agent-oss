import { describe, expect, it } from "vitest";
import { type SubscriptionChange, type SubscriptionChangeKind, subscriptionChangeNotifierWithContractEnd } from "./subscription-change-notifier";

const nowIso = "2026-12-28T00:00:00.000Z";
const tenantContractCalls = (failure: "none" | "markEnded" = "none") => {
  const calls: string[] = [];
  return {
    calls,
    repository: {
      markEnded: async (tenantId: string, endedAt: string) => {
        if (failure === "markEnded") throw new Error("tenants update failed");
        calls.push(`markEnded:${tenantId}:${endedAt}`);
      },
      clearEnded: async (tenantId: string) => {
        calls.push(`clearEnded:${tenantId}`);
      },
    },
  };
};

describe("subscriptionChangeNotifierWithContractEnd", () => {
  it.each<[SubscriptionChangeKind, string[]]>([
    ["ended", [`markEnded:tenant-a:${nowIso}`]],
    ["started", ["clearEnded:tenant-a"]],
    ["payment_failed", ["clearEnded:tenant-a"]],
    ["scheduled_cancel", ["clearEnded:tenant-a"]],
    ["stopped", []],
    ["updated", ["clearEnded:tenant-a"]],
  ])("records the contract for a %s change as %j and forwards the change", async (kind, expectedCalls) => {
    const contract = tenantContractCalls();
    const forwarded: SubscriptionChange[] = [];
    const notifier = subscriptionChangeNotifierWithContractEnd({
      tenantContractRepository: contract.repository,
      notifier: { notify: async (change) => void forwarded.push(change) },
      nowIso: () => nowIso,
    });
    await notifier.notify({ kind, tenantId: "tenant-a" });
    expect(contract.calls).toEqual(expectedCalls);
    expect(forwarded).toEqual([{ kind, tenantId: "tenant-a" }]);
  });

  it("does not forward the change when the contract end cannot be recorded", async () => {
    const forwarded: SubscriptionChange[] = [];
    const notifier = subscriptionChangeNotifierWithContractEnd({
      tenantContractRepository: tenantContractCalls("markEnded").repository,
      notifier: { notify: async (change) => void forwarded.push(change) },
      nowIso: () => nowIso,
    });
    await expect(notifier.notify({ kind: "ended", tenantId: "tenant-a" })).rejects.toThrow("tenants update failed");
    expect(forwarded).toEqual([]);
  });
});
