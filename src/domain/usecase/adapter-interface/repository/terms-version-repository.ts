import type { TermsVersion, TermsVersionKind } from "../../../terms/terms-version";
export interface TermsVersionRepository {
  findCurrent(kind: TermsVersionKind, at: string): Promise<TermsVersion | null>;
  findByKindAndName(kind: TermsVersionKind, name: string): Promise<TermsVersion | null>;
  create(version: TermsVersion): Promise<void>;
}
