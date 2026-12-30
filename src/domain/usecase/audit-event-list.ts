import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
export async function listAuditEvents(repository: AuditEventRepository, input: { tenantId: string; limit: number; offset: number }) {
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100 || !Number.isInteger(input.offset) || input.offset < 0)
    return { ok: false as const, error: "invalid_pagination" as const };
  return { ok: true as const, events: await repository.listByTenant(input.tenantId, input.limit, input.offset) };
}
