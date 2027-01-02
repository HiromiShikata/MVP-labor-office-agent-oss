import { decodeBase32 } from "../two-factor/base32";
import { matchTotpCode } from "../two-factor/totp-window";
import { totpStepAt, type UserTwoFactor } from "../two-factor/two-factor";
import type { SecretBox } from "./adapter-interface/secret-box";
import type { TotpCodeComputer } from "./adapter-interface/totp-code-computer";

export type TwoFactorCodePorts = { secretBox: SecretBox; computeCode: TotpCodeComputer };

export type TwoFactorCodeMatch = { outcome: "secret_unreadable" } | { outcome: "matched"; step: number } | { outcome: "unmatched" };

export async function twoFactorCodeMatch(
  input: { factor: UserTwoFactor; code: string | null; timestamp: string },
  ports: TwoFactorCodePorts,
): Promise<TwoFactorCodeMatch> {
  let secret: Uint8Array | null;
  try {
    secret = decodeBase32(await ports.secretBox.open(input.factor.secretCiphertext));
  } catch (error) {
    console.error("two_factor_secret_unreadable", { userId: input.factor.userId }, error);
    return { outcome: "secret_unreadable" };
  }
  if (!secret || secret.length === 0) {
    console.error("two_factor_secret_unreadable", { userId: input.factor.userId, reason: "stored secret is not base32" });
    return { outcome: "secret_unreadable" };
  }
  if (input.code === null) return { outcome: "unmatched" };
  const match = await matchTotpCode({
    secret,
    code: input.code,
    currentStep: totpStepAt(input.timestamp),
    lastUsedStep: input.factor.lastUsedStep,
    computeCode: ports.computeCode,
  });
  return match ? { outcome: "matched", step: match.matchedStep } : { outcome: "unmatched" };
}
