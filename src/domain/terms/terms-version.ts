export const TERMS_VERSION_KINDS = ["terms-of-service", "privacy-policy", "specified-commercial-transactions"] as const;
export type TermsVersionKind = (typeof TERMS_VERSION_KINDS)[number];
export type TermsVersion = { id: string; kind: TermsVersionKind; name: string; effectiveAt: string; body: string };
export const isTermsVersionKind = (value: unknown): value is TermsVersionKind =>
  typeof value === "string" && (TERMS_VERSION_KINDS as readonly string[]).includes(value);
export const isUtcIso = (value: string) => value === new Date(value).toISOString();
export const isTermsVersionEffective = (version: TermsVersion, at: string) => version.effectiveAt <= at;
