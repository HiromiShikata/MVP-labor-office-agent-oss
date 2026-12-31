import type { EvidenceMaterialRecord, EvidenceMaterialRepository } from "../../domain/usecase/adapter-interface/repository/evidence-material-repository";

export class D1EvidenceMaterialRepository implements EvidenceMaterialRepository {
  constructor(private readonly db: D1Database) {}

  async insert(record: EvidenceMaterialRecord): Promise<void> {
    await this.db
      .prepare(
        "INSERT INTO tenant_evidence_materials(id,tenant_id,client_id,title,body,locator,source_url,source_version,registered_by,registered_at) VALUES(?,?,?,?,?,?,?,?,?,?)",
      )
      .bind(
        record.id,
        record.tenantId,
        record.clientId,
        record.title,
        record.body,
        record.locator,
        record.sourceUrl,
        record.sourceVersion,
        record.registeredBy,
        record.registeredAt,
      )
      .run();
  }
}
