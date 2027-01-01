import type { WorkRuleRepository } from "../../domain/usecase/adapter-interface/repository/work-rule-repository";

type WorkRuleDatabaseRecord = { id: string; version: string; effective_on: string; source_name: string };

export class D1WorkRuleRepository implements WorkRuleRepository {
  constructor(private readonly db: D1Database) {}

  async listByClient(clientId: string) {
    const rows = await this.db
      .prepare("SELECT id,version,effective_on,source_name FROM work_rules WHERE client_id=? ORDER BY effective_on DESC,id")
      .bind(clientId)
      .all<WorkRuleDatabaseRecord>();
    return rows.results.map((row) => ({ id: row.id, version: row.version, effectiveOn: row.effective_on, sourceName: row.source_name }));
  }
}
