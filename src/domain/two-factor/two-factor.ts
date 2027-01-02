export const TOTP_PERIOD_SECONDS = 30;
export const TOTP_SECRET_BYTES = 20;
export const TWO_FACTOR_RECOVERY_CODE_COUNT = 8;
export const TWO_FACTOR_LOGIN_CHALLENGE_LIFETIME_SECONDS = 300;

export type UserTwoFactor = {
  userId: string;
  tenantId: string | null;
  secretCiphertext: string;
  enabledAt: string | null;
  lastUsedStep: number | null;
};

export type TwoFactorRecoveryCode = { id: string; codeDigest: string };

export type TwoFactorLoginChallenge = {
  tokenDigest: string;
  userId: string;
  createdAt: string;
  expiresAt: string;
  consumedAt: string | null;
};

export function totpStepAt(timestamp: string): number {
  return Math.floor(Date.parse(timestamp) / 1000 / TOTP_PERIOD_SECONDS);
}
