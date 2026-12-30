import type { AuditEvent } from "../../../audit/audit-event";
export interface AuditEventRepository {
  create(event: AuditEvent): Promise<void>;
  listByTenant(tenantId: string, limit: number, offset: number): Promise<AuditEvent[]>;
}
