export const PASSWORD_MIN_LENGTH = 12;
export const PASSWORD_MAX_LENGTH = 256;
export type PasswordPolicyResult = { outcome: "valid" } | { outcome: "too_short" } | { outcome: "too_long" };
export function checkPasswordPolicy(password: string): PasswordPolicyResult {
  if (password.length < PASSWORD_MIN_LENGTH) return { outcome: "too_short" };
  if (password.length > PASSWORD_MAX_LENGTH) return { outcome: "too_long" };
  return { outcome: "valid" };
}
