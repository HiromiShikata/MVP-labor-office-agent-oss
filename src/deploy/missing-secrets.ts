export const PAID_FEATURE_SECRET_NAMES: readonly string[] = [
  "SSO_SECRET_KEY",
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "SES_ACCESS_KEY_ID",
  "SES_SECRET_ACCESS_KEY",
  "TWO_FACTOR_SECRET_KEY",
  "TWO_FACTOR_ISSUER",
  "LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES",
  "LOGIN_THROTTLE_IP_MAX_FAILURES",
  "LOGIN_THROTTLE_WINDOW_SECONDS",
  "LOGIN_THROTTLE_LOCK_SECONDS",
];

const POSITIVE_INTEGER_SETTING_NAMES: readonly string[] = [
  "LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES",
  "LOGIN_THROTTLE_IP_MAX_FAILURES",
  "LOGIN_THROTTLE_WINDOW_SECONDS",
  "LOGIN_THROTTLE_LOCK_SECONDS",
];

const decodesToBytes = (value: string, byteLength: number): boolean => {
  try {
    return atob(value).length === byteLength;
  } catch {
    return false;
  }
};

const isUsableValue = (name: string, value: string | undefined): boolean => {
  if (!value) return false;
  if (name === "TWO_FACTOR_SECRET_KEY") return decodesToBytes(value, 32);
  return !POSITIVE_INTEGER_SETTING_NAMES.includes(name) || /^[1-9][0-9]*$/.test(value);
};

export function findMissingRequiredSecrets(input: { tenantAuthEnabled: boolean; values: Readonly<Record<string, string | undefined>> }): string[] {
  if (!input.tenantAuthEnabled) return [];
  return PAID_FEATURE_SECRET_NAMES.filter((name) => !isUsableValue(name, input.values[name]));
}
