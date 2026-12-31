import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
import { userSessionIssue } from "./user-session-issue";
export type TwoFactorLoginChallengeIssuer = (user: User, timestamp: string) => Promise<{ challengeToken: string } | null>;
export type UserLoginPorts = {
  userRepository: Pick<UserRepository, "findByEmail">;
  sessionRepository: UserSessionRepository;
  passwordHasher: PasswordHasher;
  sessionTokenCodec: UserSessionTokenCodec;
  issueTwoFactorLoginChallenge?: TwoFactorLoginChallengeIssuer;
};
export type UserLoginResult =
  | { outcome: "authenticated"; token: string; user: User; expiresAt: string }
  | { outcome: "two_factor_required"; challengeToken: string }
  | { outcome: "invalid_credentials" };
export async function userLogin(input: { email: string; password: string; timestamp: string }, ports: UserLoginPorts): Promise<UserLoginResult> {
  const parsed = parseEmailAddress(input.email);
  const found = parsed.outcome === "valid" ? await ports.userRepository.findByEmail(parsed.email) : null;
  const verified = await ports.passwordHasher.verify(input.password, found?.passwordHash ?? null);
  if (!found || !verified) return { outcome: "invalid_credentials" };
  const challenge = ports.issueTwoFactorLoginChallenge ? await ports.issueTwoFactorLoginChallenge(found.user, input.timestamp) : null;
  if (challenge) return { outcome: "two_factor_required", challengeToken: challenge.challengeToken };
  const session = await userSessionIssue({ userId: found.user.id, timestamp: input.timestamp }, ports);
  return { outcome: "authenticated", token: session.token, user: found.user, expiresAt: session.expiresAt };
}
