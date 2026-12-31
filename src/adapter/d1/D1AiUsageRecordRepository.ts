import type { AiUsageRecord, AiUsageRecordRepository } from "../../domain/usecase/adapter-interface/repository/ai-usage-record-repository";

type AiUsageRecordDatabaseRecord = {
  id: string;
  consultation_id: string | null;
  procedure_case_id: string | null;
  client_id: string;
  task: string;
  model: string;
  decision: string;
  confidence: number | null;
  created_at: string;
};

const selectRecords = `SELECT agent_runs.id,agent_runs.consultation_id,agent_runs.procedure_case_id,COALESCE(consultations.client_id,procedure_cases.client_id) AS client_id,agent_runs.task,agent_runs.model,agent_runs.decision,agent_runs.confidence,agent_runs.created_at FROM agent_runs LEFT JOIN consultations ON consultations.id=agent_runs.consultation_id LEFT JOIN procedure_cases ON procedure_cases.id=agent_runs.procedure_case_id JOIN clients ON clients.id=COALESCE(consultations.client_id,procedure_cases.client_id) WHERE clients.tenant_id=?`;

export class D1AiUsageRecordRepository implements AiUsageRecordRepository {
  constructor(private readonly db: D1Database) {}

  async listByTenant(input: { tenantId: string; clientIds: readonly string[] | null; limit: number; offset: number }): Promise<AiUsageRecord[]> {
    const clientFilter = input.clientIds === null ? "" : ` AND clients.id IN (${input.clientIds.map(() => "?").join(",")})`;
    const values = [input.tenantId, ...(input.clientIds ?? []), input.limit, input.offset];
    const result = await this.db
      .prepare(`${selectRecords}${clientFilter} ORDER BY agent_runs.created_at DESC,agent_runs.id ASC LIMIT ? OFFSET ?`)
      .bind(...values)
      .all<AiUsageRecordDatabaseRecord>();
    return result.results.map((row) => ({
      id: row.id,
      consultationId: row.consultation_id,
      procedureCaseId: row.procedure_case_id,
      clientId: row.client_id,
      task: row.task,
      model: row.model,
      decision: row.decision,
      confidence: row.confidence,
      createdAt: row.created_at,
    }));
  }
}
