export const PAID_FEATURE_SECRET_NAMES: readonly string[] = [
  "SSO_SECRET_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SES_ACCESS_KEY_ID",
  "SES_SECRET_ACCESS_KEY",
  "TWO_FACTOR_SECRET_KEY",
  "LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES",
  "LOGIN_THROTTLE_IP_MAX_FAILURES",
  "LOGIN_THROTTLE_WINDOW_SECONDS",
  "LOGIN_THROTTLE_LOCK_SECONDS",
];

export function findMissingRequiredSecrets(input: { tenantAuthEnabled: boolean; values: Readonly<Record<string, string | undefined>> }): string[] {
  if (!input.tenantAuthEnabled) return [];
  return PAID_FEATURE_SECRET_NAMES.filter((name) => !input.values[name]);
}
