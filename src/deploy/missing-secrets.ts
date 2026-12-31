export const PAID_FEATURE_SECRET_NAMES: readonly string[] = [
  "SSO_SECRET_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SES_ACCESS_KEY_ID",
  "SES_SECRET_ACCESS_KEY",
];

export function findMissingRequiredSecrets(input: { tenantAuthEnabled: boolean; values: Readonly<Record<string, string | undefined>> }): string[] {
  if (!input.tenantAuthEnabled) return [];
  return PAID_FEATURE_SECRET_NAMES.filter((name) => !input.values[name]);
}
