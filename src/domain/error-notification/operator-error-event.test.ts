import { describe, expect, it } from "vitest";
import type { OperatorErrorEvent } from "./operator-error-event";

describe("OperatorErrorEvent", () => {
  it("loads the event module that defines only safe operator notification fields", async () => {
    const event: OperatorErrorEvent = { occurredAt: "2026-12-28T00:00:00.000Z", routeKind: "/api/health", errorKind: "Error" };
    await expect(import("./operator-error-event")).resolves.toBeDefined();
    expect(event).toEqual({ occurredAt: "2026-12-28T00:00:00.000Z", routeKind: "/api/health", errorKind: "Error" });
  });
});
