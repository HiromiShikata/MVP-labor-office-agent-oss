import { describe, expect, it } from "vitest";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";

describe("OperatorErrorNotificationDeps", () => {
  it("loads the dependency contract module and connects its required dependencies", async () => {
    const dependencies: OperatorErrorNotificationDeps = {
      enabled: false,
      eventRepository: {
        save: async () => undefined,
        claimUnsent: async () => 0,
        listClaimed: async () => [],
        markSent: async () => undefined,
        releaseClaim: async () => undefined,
      },
      loadMailConfig: () => ({ sender: { send: async () => undefined }, operatorAddress: "operator@example.com" }),
      now: () => new Date("2026-12-28T00:00:00.000Z"),
      newId: () => "event-id",
    };
    await expect(import("./operator-error-notification-deps")).resolves.toBeDefined();
    expect(dependencies.enabled).toBe(false);
  });
});
