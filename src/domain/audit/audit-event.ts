export type AuditEvent = { id: string; tenantId: string; actorUserId: string; action: string; targetPath: string; status: number; occurredAt: string };
