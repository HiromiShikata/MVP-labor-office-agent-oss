import { describe, expect, it } from "vitest";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import { listAuditEvents } from "./audit-event-list";

describe("listAuditEvents", () => {
  it.each([
    [0, 0],
    [101, 0],
    [1.5, 0],
    [1, -1],
    [1, 0.5],
  ])("rejects limit %s and offset %s", async (limit, offset) => {
    await expect(
      listAuditEvents({ listByTenant: async () => [] } as unknown as AuditEventRepository, { tenantId: "tenant-a", limit, offset }),
    ).resolves.toEqual({ ok: false, error: "invalid_pagination" });
  });

  it("returns the repository page", async () => {
    const events = [
      {
        id: "event-a",
        tenantId: "tenant-a",
        actorUserId: "user-a",
        action: "POST /api/roles",
        targetPath: "/api/roles",
        status: 201,
        occurredAt: "2026-12-27T00:00:00.000Z",
      },
    ];
    const repository = { listByTenant: async () => events } as unknown as AuditEventRepository;
    await expect(listAuditEvents(repository, { tenantId: "tenant-a", limit: 50, offset: 0 })).resolves.toEqual({ ok: true, events });
  });
});
