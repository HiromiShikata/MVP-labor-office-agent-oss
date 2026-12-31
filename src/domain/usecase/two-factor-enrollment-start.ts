import { encodeBase32 } from "../two-factor/base32";
import type { User } from "../user/user";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import type { SecretBox } from "./adapter-interface/secret-box";
import type { TotpSecretGenerator } from "./adapter-interface/totp-secret-generator";

export async function twoFactorEnrollmentStart(
  input: { user: User; timestamp: string },
  ports: { userTwoFactorRepository: UserTwoFactorRepository; secretBox: SecretBox; secretGenerator: TotpSecretGenerator },
): Promise<{ outcome: "started"; secretBase32: string } | { outcome: "already_enabled" }> {
  const secretBase32 = encodeBase32(ports.secretGenerator.generate());
  const saved = await ports.userTwoFactorRepository.savePending({
    userId: input.user.id,
    tenantId: input.user.tenantId,
    secretCiphertext: await ports.secretBox.seal(secretBase32),
    timestamp: input.timestamp,
  });
  return saved ? { outcome: "started", secretBase32 } : { outcome: "already_enabled" };
}
