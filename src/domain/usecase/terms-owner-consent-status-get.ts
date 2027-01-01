import type { TermsConsentRepository } from "./adapter-interface/repository/terms-consent-repository";
import type { TermsVersionRepository } from "./adapter-interface/repository/terms-version-repository";

export type TermsOwnerConsentStatus = {
  hasOwnerAcceptedCurrentTermsOfService: boolean;
  hasOwnerAcceptedCurrentPrivacyPolicy: boolean;
};

export async function getTermsOwnerConsentStatus(
  input: { tenantId: string; at: string },
  dependencies: { termsVersionRepository: TermsVersionRepository; termsConsentRepository: TermsConsentRepository },
): Promise<TermsOwnerConsentStatus> {
  const hasAcceptedCurrentVersion = async (kind: "terms-of-service" | "privacy-policy"): Promise<boolean> => {
    const version = await dependencies.termsVersionRepository.findCurrent(kind, input.at);
    return version !== null && (await dependencies.termsConsentRepository.hasOwnerConsent(input.tenantId, kind, version.id));
  };
  return {
    hasOwnerAcceptedCurrentTermsOfService: await hasAcceptedCurrentVersion("terms-of-service"),
    hasOwnerAcceptedCurrentPrivacyPolicy: await hasAcceptedCurrentVersion("privacy-policy"),
  };
}
