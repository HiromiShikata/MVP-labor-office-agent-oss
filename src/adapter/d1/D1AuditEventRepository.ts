import type { AuditEvent } from "../../domain/audit/audit-event";
import type { AuditEventRepository } from "../../domain/usecase/adapter-interface/repository/audit-event-repository";

type AuditRow = { id: string; tenant_id: string; actor_user_id: string; action: string; target_path: string; status: number; occurred_at: string };
const map = (row: AuditRow): AuditEvent => ({
  id: row.id,
  tenantId: row.tenant_id,
  actorUserId: row.actor_user_id,
  action: row.action,
  targetPath: row.target_path,
  status: row.status,
  occurredAt: row.occurred_at,
});
export class D1AuditEventRepository implements AuditEventRepository {
  constructor(private readonly db: D1Database) {}
  async create(event: AuditEvent) {
    await this.db
      .prepare("INSERT INTO audit_events(id,tenant_id,actor_user_id,action,target_path,status,occurred_at) VALUES(?,?,?,?,?,?,?)")
      .bind(event.id, event.tenantId, event.actorUserId, event.action, event.targetPath, event.status, event.occurredAt)
      .run();
  }
  async listByTenant(tenantId: string, limit: number, offset: number) {
    const rows = await this.db
      .prepare(
        "SELECT id,tenant_id,actor_user_id,action,target_path,status,occurred_at FROM audit_events WHERE tenant_id=? ORDER BY occurred_at DESC,id DESC LIMIT ? OFFSET ?",
      )
      .bind(tenantId, limit, offset)
      .all<AuditRow>();
    return rows.results.map(map);
  }
}
