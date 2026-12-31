import { describe, expect, it } from "vitest";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import { recordAuditEvent } from "./audit-event-record";

describe("recordAuditEvent", () => {
  it("writes the complete event and propagates repository failures", async () => {
    const event = {
      id: "event-a",
      tenantId: "tenant-a",
      actorUserId: "user-a",
      action: "PUT /api/roles/:id",
      targetPath: "/api/roles/role-a",
      status: 200,
      occurredAt: new Date("2026-12-27T00:00:00.000Z").toISOString(),
    };
    const saved: unknown[] = [];
    const repository = { create: async (value: unknown) => void saved.push(value) } as unknown as AuditEventRepository;
    await expect(recordAuditEvent(repository, event)).resolves.toEqual({ ok: true });
    expect(saved).toEqual([event]);
    const failing = {
      create: async () => {
        throw new Error("database unavailable");
      },
    } as unknown as AuditEventRepository;
    await expect(recordAuditEvent(failing, event)).rejects.toThrow("database unavailable");
  });
});
