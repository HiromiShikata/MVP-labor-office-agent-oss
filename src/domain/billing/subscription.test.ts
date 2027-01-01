import { describe, expect, it } from "vitest";
import { isTenantEntitled, type Subscription, type SubscriptionStatus } from "./subscription";

const subscription = (status: SubscriptionStatus): Subscription => ({
  tenantId: "tenant-a",
  stripeCustomerId: "cus_a",
  stripeSubscriptionId: "sub_a",
  status,
  currentPeriodStart: "2026-12-01T00:00:00.000Z",
  currentPeriodEnd: "2027-01-01T00:00:00.000Z",
  cancelAtPeriodEnd: false,
  updatedAt: "2026-12-01T00:00:00.000Z",
});

describe("isTenantEntitled", () => {
  it("returns the entitlement required by every subscription status", () => {
    const cases = [
      ["incomplete", false],
      ["incomplete_expired", false],
      ["trialing", false],
      ["active", true],
      ["past_due", true],
      ["canceled", false],
      ["unpaid", false],
      ["paused", false],
      [null, false],
    ] as const;
    for (const [status, expected] of cases) {
      expect(isTenantEntitled(status === null ? null : subscription(status))).toBe(expected);
    }
  });
});
