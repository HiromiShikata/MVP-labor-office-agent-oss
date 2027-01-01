import { describe, expect, it, vi } from "vitest";
import { ConsoleUnexpectedSubscriptionNotifier } from "./ConsoleUnexpectedSubscriptionNotifier";

describe("ConsoleUnexpectedSubscriptionNotifier", () => {
  it("records the tenant and the second Stripe subscription with console.error", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    await new ConsoleUnexpectedSubscriptionNotifier().notifyUnexpectedSubscription({ tenantId: "tenant-a", stripeSubscriptionId: "sub_b" });
    expect(spy).toHaveBeenCalledTimes(1);
    const message = String(spy.mock.calls[0][0]);
    expect(message).toContain("tenant-a");
    expect(message).toContain("sub_b");
    spy.mockRestore();
  });
});
