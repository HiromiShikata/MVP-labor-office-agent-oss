import type { TwoFactorRecoveryCode, UserTwoFactor } from "../../../two-factor/two-factor";

export interface UserTwoFactorRepository {
  findByUserId(userId: string): Promise<UserTwoFactor | null>;
  savePending(factor: { userId: string; tenantId: string | null; secretCiphertext: string; timestamp: string }): Promise<boolean>;
  enable(input: { userId: string; secretCiphertext: string; usedStep: number; recoveryCodes: TwoFactorRecoveryCode[]; timestamp: string }): Promise<boolean>;
  advanceLastUsedStep(userId: string, step: number, timestamp: string): Promise<boolean>;
  hasUnusedRecoveryCode(userId: string, codeDigest: string): Promise<boolean>;
  consumeRecoveryCode(userId: string, codeDigest: string, timestamp: string): Promise<boolean>;
  countUnusedRecoveryCodes(userId: string): Promise<number>;
  replaceRecoveryCodes(userId: string, recoveryCodes: TwoFactorRecoveryCode[], timestamp: string): Promise<void>;
  deleteByUserId(userId: string): Promise<void>;
}
