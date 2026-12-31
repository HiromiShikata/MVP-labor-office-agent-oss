import { describe, expect, it } from "vitest";
import type { AuditEvent } from "./audit-event";
import "./audit-event";

describe("AuditEvent", () => {
  it("represents the tenant-scoped state-changing record", () => {
    const event: AuditEvent = {
      id: "event-a",
      tenantId: "tenant-a",
      actorUserId: "user-a",
      action: "POST /api/roles",
      targetPath: "/api/roles",
      status: 201,
      occurredAt: new Date("2026-12-27T00:00:00.000Z").toISOString(),
    };
    expect(event.occurredAt).toBe("2026-12-27T00:00:00.000Z");
    expect(event.action).toBe("POST /api/roles");
  });
});
