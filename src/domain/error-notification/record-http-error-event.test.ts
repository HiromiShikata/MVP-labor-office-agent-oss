import { describe, expect, it, vi } from "vitest";
import type { OperatorErrorNotificationDeps } from "./operator-error-notification-deps";
import { recordHttpErrorEvent } from "./record-http-error-event";

const dependencies = (enabled: boolean, save: (event: unknown) => Promise<void>, error = new Error("secret")) =>
  ({
    enabled,
    eventRepository: { save },
    loadMailConfig: () => {
      throw error;
    },
    now: () => new Date("2026-12-28T01:02:03.000Z"),
    newId: () => "event-id",
  }) as unknown as OperatorErrorNotificationDeps;

describe("recordHttpErrorEvent", () => {
  it("saves a sanitized HTTP event only when enabled", async () => {
    const saved: unknown[] = [];
    await recordHttpErrorEvent(
      dependencies(true, async (event) => {
        saved.push(event);
      }),
      { error: new Error("secret"), routePath: "/api/clients/:id" },
    );
    expect(saved).toEqual([{ occurredAt: "2026-12-28T01:02:03.000Z", routeKind: "/api/clients/:id", errorKind: "Error" }]);
  });

  it("does nothing when disabled and swallows repository failures without logging secrets", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await recordHttpErrorEvent(
      dependencies(false, async () => {
        throw new Error("secret");
      }),
      { error: new Error("secret"), routePath: "/api/clients" },
    );
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
