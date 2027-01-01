import type { AuditEvent } from "../../../audit/audit-event";
import type { TermsConsent } from "../../../terms/terms-consent";
export interface TermsConsentRepository {
  findByUserAndVersion(userId: string, termsVersionId: string): Promise<TermsConsent | null>;
  createWithAuditEvent(consent: TermsConsent, auditEvent: AuditEvent): Promise<boolean>;
  hasOwnerConsent(tenantId: string, kind: TermsConsent["kind"], versionId: string): Promise<boolean>;
}
