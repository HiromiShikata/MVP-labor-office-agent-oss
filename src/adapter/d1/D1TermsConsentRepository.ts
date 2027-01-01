import type { AuditEvent } from "../../domain/audit/audit-event";
import type { TermsConsent } from "../../domain/terms/terms-consent";
import type { TermsConsentRepository } from "../../domain/usecase/adapter-interface/repository/terms-consent-repository";

type Row = { id: string; tenant_id: string; user_id: string; terms_version_id: string; kind: TermsConsent["kind"]; name: string; consented_at: string };
const map = (row: Row): TermsConsent => ({
  id: row.id,
  tenantId: row.tenant_id,
  userId: row.user_id,
  termsVersionId: row.terms_version_id,
  kind: row.kind,
  name: row.name,
  consentedAt: row.consented_at,
});
export class D1TermsConsentRepository implements TermsConsentRepository {
  constructor(private readonly db: D1Database) {}
  async findByUserAndVersion(userId: string, termsVersionId: string) {
    const row = await this.db
      .prepare(
        "SELECT c.id,c.tenant_id,c.user_id,c.terms_version_id,v.kind,v.name,c.consented_at FROM terms_consents c JOIN terms_versions v ON v.id=c.terms_version_id WHERE c.user_id=? AND c.terms_version_id=?",
      )
      .bind(userId, termsVersionId)
      .first<Row>();
    return row ? map(row) : null;
  }
  async createWithAuditEvent(consent: TermsConsent, auditEvent: AuditEvent) {
    const [consentResult] = await this.db.batch([
      this.db
        .prepare("INSERT OR IGNORE INTO terms_consents(id,tenant_id,user_id,terms_version_id,consented_at) VALUES(?,?,?,?,?)")
        .bind(consent.id, consent.tenantId, consent.userId, consent.termsVersionId, consent.consentedAt),
      this.db
        .prepare(
          "INSERT INTO audit_events(id,tenant_id,actor_user_id,action,target_path,status,occurred_at) SELECT ?,?,?,?,?,?,? WHERE EXISTS (SELECT 1 FROM terms_consents WHERE id=?)",
        )
        .bind(
          auditEvent.id,
          auditEvent.tenantId,
          auditEvent.actorUserId,
          auditEvent.action,
          auditEvent.targetPath,
          auditEvent.status,
          auditEvent.occurredAt,
          consent.id,
        ),
    ]);
    return consentResult.meta.changes === 1;
  }
  async hasOwnerConsent(tenantId: string, kind: TermsConsent["kind"], versionId: string) {
    const row = await this.db
      .prepare(
        "SELECT 1 AS accepted FROM terms_consents c JOIN users u ON u.id=c.user_id JOIN terms_versions v ON v.id=c.terms_version_id WHERE c.tenant_id=? AND u.role='Owner' AND v.kind=? AND v.id=? LIMIT 1",
      )
      .bind(tenantId, kind, versionId)
      .first<{ accepted: number }>();
    return row !== null;
  }
}
