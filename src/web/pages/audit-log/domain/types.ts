export type AuditEventRecord = {
  id: string;
  tenantId: string;
  actorUserId: string;
  action: string;
  targetPath: string;
  status: number;
  occurredAt: string;
};

export type AuditEventListResponse = { events: AuditEventRecord[] };

export const AUDIT_LOG_PAGE_SIZE = 50;

export const parseAuditLogOffset = (value: string | null): number => {
  const offset = Number(value ?? 0);
  return Number.isInteger(offset) && offset >= 0 ? offset : 0;
};
