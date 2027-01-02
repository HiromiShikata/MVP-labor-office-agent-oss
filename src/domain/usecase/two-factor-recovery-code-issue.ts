import { TWO_FACTOR_RECOVERY_CODE_COUNT } from "../two-factor/two-factor";
import type { RecoveryCodeCodec } from "./adapter-interface/recovery-code-codec";

export async function twoFactorRecoveryCodeIssue(codec: RecoveryCodeCodec) {
  const issued = await Promise.all(Array.from({ length: TWO_FACTOR_RECOVERY_CODE_COUNT }, () => codec.issue()));
  return {
    codes: issued.map((recoveryCode) => recoveryCode.code),
    records: issued.map((recoveryCode) => ({ id: crypto.randomUUID(), codeDigest: recoveryCode.codeDigest })),
  };
}
