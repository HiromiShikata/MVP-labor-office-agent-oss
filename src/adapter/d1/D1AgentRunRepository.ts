import type { AgentRunRecord, AgentRunRepository } from "../../domain/usecase/adapter-interface/repository/agent-run-repository";

export class D1AgentRunRepository implements AgentRunRepository {
  constructor(private readonly db: D1Database) {}

  async list(criteria: Parameters<AgentRunRepository["list"]>[0]) {
    if (criteria.clientIds?.length === 0) return { records: [], total: 0 };
    const conditions: string[] = [];
    const parameters: unknown[] = [];
    if (criteria.consultationId) {
      conditions.push("consultation_id=?");
      parameters.push(criteria.consultationId);
    }
    if (criteria.clientIds) {
      const placeholders = criteria.clientIds.map(() => "?").join(",");
      conditions.push(
        `(consultation_id IN (SELECT id FROM consultations WHERE client_id IN (${placeholders})) OR procedure_case_id IN (SELECT id FROM procedure_cases WHERE client_id IN (${placeholders})))`,
      );
      parameters.push(...criteria.clientIds, ...criteria.clientIds);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    const total = await this.db
      .prepare(`SELECT COUNT(*) AS total FROM agent_runs${where}`)
      .bind(...parameters)
      .first<{ total: number }>();
    const rows = await this.db
      .prepare(
        `SELECT id,consultation_id,procedure_case_id,task,model,confidence,decision,created_at FROM agent_runs${where} ORDER BY created_at DESC,id DESC LIMIT ? OFFSET ?`,
      )
      .bind(...parameters, criteria.limit, criteria.offset)
      .all<AgentRunDatabaseRecord>();
    return { records: rows.results.map(mapAgentRun), total: total?.total ?? rows.results.length };
  }

  async find(id: string) {
    const row = await this.db
      .prepare("SELECT id,consultation_id,procedure_case_id,task,model,confidence,decision,created_at FROM agent_runs WHERE id=?")
      .bind(id)
      .first<AgentRunDatabaseRecord>();
    return row ? mapAgentRun(row) : null;
  }
}

type AgentRunDatabaseRecord = {
  id: string;
  consultation_id: string | null;
  procedure_case_id: string | null;
  task: string;
  model: string;
  confidence: number | null;
  decision: string;
  created_at: string;
};

const mapAgentRun = (row: AgentRunDatabaseRecord): AgentRunRecord => ({
  id: row.id,
  consultationId: row.consultation_id,
  procedureCaseId: row.procedure_case_id,
  task: row.task,
  model: row.model,
  confidence: row.confidence,
  decision: row.decision,
  createdAt: row.created_at,
});
