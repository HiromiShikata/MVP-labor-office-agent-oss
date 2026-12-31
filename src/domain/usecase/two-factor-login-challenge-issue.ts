import { TWO_FACTOR_LOGIN_CHALLENGE_LIFETIME_SECONDS } from "../two-factor/two-factor";
import type { TwoFactorLoginChallengeRepository } from "./adapter-interface/repository/two-factor-login-challenge-repository";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";

export async function twoFactorLoginChallengeIssue(
  input: { userId: string; timestamp: string },
  ports: {
    userTwoFactorRepository: UserTwoFactorRepository;
    challengeRepository: TwoFactorLoginChallengeRepository;
    tokenCodec: UserSessionTokenCodec;
  },
): Promise<{ challengeToken: string } | null> {
  const factor = await ports.userTwoFactorRepository.findByUserId(input.userId);
  if (!factor?.enabledAt) return null;
  const issued = await ports.tokenCodec.issue();
  await ports.challengeRepository.create({
    tokenDigest: issued.tokenDigest,
    userId: input.userId,
    createdAt: input.timestamp,
    expiresAt: new Date(Date.parse(input.timestamp) + TWO_FACTOR_LOGIN_CHALLENGE_LIFETIME_SECONDS * 1000).toISOString(),
    consumedAt: null,
  });
  return { challengeToken: issued.token };
}
