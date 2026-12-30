export type AiUsageRecord = {
  id: string;
  consultationId: string | null;
  procedureCaseId: string | null;
  clientId: string;
  task: string;
  model: string;
  decision: string;
  confidence: number | null;
  createdAt: string;
};
export type AiUsageRecordRepository = {
  listByTenant(input: { tenantId: string; clientIds: readonly string[] | null; limit: number; offset: number }): Promise<AiUsageRecord[]>;
};
