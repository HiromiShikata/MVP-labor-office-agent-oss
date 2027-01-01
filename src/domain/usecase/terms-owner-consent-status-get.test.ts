import { describe, expect, it } from "vitest";
import type { TermsConsent } from "../terms/terms-consent";
import type { TermsVersion, TermsVersionKind } from "../terms/terms-version";
import type { TermsConsentRepository } from "./adapter-interface/repository/terms-consent-repository";
import type { TermsVersionRepository } from "./adapter-interface/repository/terms-version-repository";
import { getTermsOwnerConsentStatus } from "./terms-owner-consent-status-get";

const versions: TermsVersion[] = [
  { id: "tos-old", kind: "terms-of-service", name: "2020-01", effectiveAt: "2020-01-01T00:00:00.000Z", body: "old" },
  { id: "tos-current", kind: "terms-of-service", name: "2021-06", effectiveAt: "2021-06-01T00:00:00.000Z", body: "current" },
  { id: "tos-future", kind: "terms-of-service", name: "2099-01", effectiveAt: "2099-01-01T00:00:00.000Z", body: "future" },
  { id: "pp-current", kind: "privacy-policy", name: "2021-06", effectiveAt: "2021-06-01T00:00:00.000Z", body: "privacy" },
];

const versionRepository = (): TermsVersionRepository => ({
  findCurrent: async (kind: TermsVersionKind, at: string) =>
    versions
      .filter((version) => version.kind === kind && version.effectiveAt <= at)
      .sort((left, right) => right.effectiveAt.localeCompare(left.effectiveAt))[0] ?? null,
  findByKindAndName: async () => null,
  create: async () => undefined,
});

const consentRepository = (consented: string[]): TermsConsentRepository => ({
  findByUserAndVersion: async (): Promise<TermsConsent | null> => null,
  createWithAuditEvent: async () => false,
  hasOwnerConsent: async (tenantId: string, _kind: TermsConsent["kind"], versionId: string) => tenantId === "tenant-a" && consented.includes(versionId),
});

describe("getTermsOwnerConsentStatus", () => {
  it.each([
    {
      name: "neither current version is accepted by the Owner",
      consented: [],
      expected: { hasOwnerAcceptedCurrentTermsOfService: false, hasOwnerAcceptedCurrentPrivacyPolicy: false },
    },
    {
      name: "only the old terms version is accepted, which does not count",
      consented: ["tos-old"],
      expected: { hasOwnerAcceptedCurrentTermsOfService: false, hasOwnerAcceptedCurrentPrivacyPolicy: false },
    },
    {
      name: "only the current terms of service is accepted",
      consented: ["tos-current"],
      expected: { hasOwnerAcceptedCurrentTermsOfService: true, hasOwnerAcceptedCurrentPrivacyPolicy: false },
    },
    {
      name: "both current versions are accepted",
      consented: ["tos-current", "pp-current"],
      expected: { hasOwnerAcceptedCurrentTermsOfService: true, hasOwnerAcceptedCurrentPrivacyPolicy: true },
    },
  ])("reports status when $name", async ({ consented, expected }) => {
    const status = await getTermsOwnerConsentStatus(
      { tenantId: "tenant-a", at: "2026-12-28T00:00:00.000Z" },
      { termsVersionRepository: versionRepository(), termsConsentRepository: consentRepository(consented) },
    );
    expect(status).toEqual(expected);
  });

  it("does not count a consent recorded under another tenant", async () => {
    const status = await getTermsOwnerConsentStatus(
      { tenantId: "tenant-b", at: "2026-12-28T00:00:00.000Z" },
      { termsVersionRepository: versionRepository(), termsConsentRepository: consentRepository(["tos-current", "pp-current"]) },
    );
    expect(status).toEqual({ hasOwnerAcceptedCurrentTermsOfService: false, hasOwnerAcceptedCurrentPrivacyPolicy: false });
  });
});
