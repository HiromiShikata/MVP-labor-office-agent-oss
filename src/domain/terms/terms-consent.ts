import type { TermsVersionKind } from "./terms-version";
export type TermsConsent = { id: string; tenantId: string; userId: string; termsVersionId: string; kind: TermsVersionKind; name: string; consentedAt: string };
