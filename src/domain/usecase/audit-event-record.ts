import type { AuditEvent } from "../audit/audit-event";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
export async function recordAuditEvent(repository: AuditEventRepository, event: AuditEvent) {
  await repository.create(event);
  return { ok: true as const };
}
