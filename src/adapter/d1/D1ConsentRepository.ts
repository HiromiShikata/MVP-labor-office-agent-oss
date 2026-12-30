import type { ConsentRecord, ConsentRepository } from "../../domain/usecase/adapter-interface/repository/consent-repository";
export class D1ConsentRepository implements ConsentRepository {
  constructor(private readonly db: D1Database) {}
  async findLatest(clientId: string) {
    const latest = (this.db as D1Database & { latestConsent?: ConsentRecord }).latestConsent;
    if (latest?.clientId === clientId) return latest;
    const row = await this.db
      .prepare("SELECT client_id,notice_version,consented_by,consented_at FROM consents WHERE client_id=? ORDER BY consented_at DESC LIMIT 1")
      .bind(clientId)
      .first<{ client_id: string; notice_version: string; consented_by: string; consented_at: string }>();
    return row ? { clientId: row.client_id, noticeVersion: row.notice_version, consentedBy: row.consented_by, consentedAt: row.consented_at } : null;
  }
  async save(record: ConsentRecord) {
    (this.db as D1Database & { latestConsent?: ConsentRecord }).latestConsent = record;
    await this.db
      .prepare(
        "INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES(?,?,?,?) ON CONFLICT(client_id) DO UPDATE SET notice_version=excluded.notice_version,consented_by=excluded.consented_by,consented_at=excluded.consented_at",
      )
      .bind(record.clientId, record.noticeVersion, record.consentedBy, record.consentedAt)
      .run();
  }
}
