import type { User } from "../user/user";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import { recordAuditEvent } from "./audit-event-record";

export async function userAuditEventRecord(
  repository: AuditEventRepository,
  event: { user: User; action: string; targetPath: string; status: number; timestamp: string },
) {
  if (!event.user.tenantId) return;
  await recordAuditEvent(repository, {
    id: crypto.randomUUID(),
    tenantId: event.user.tenantId,
    actorUserId: event.user.id,
    action: event.action,
    targetPath: event.targetPath,
    status: event.status,
    occurredAt: event.timestamp,
  });
}
