import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import { USER_SESSION_LIFETIME_SECONDS } from "../user/user-session";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
export type UserLoginPorts = {
  userRepository: Pick<UserRepository, "findByEmail">;
  sessionRepository: UserSessionRepository;
  passwordHasher: PasswordHasher;
  sessionTokenCodec: UserSessionTokenCodec;
};
export type UserLoginResult = { outcome: "authenticated"; token: string; user: User; expiresAt: string } | { outcome: "invalid_credentials" };
export async function userLogin(input: { email: string; password: string; timestamp: string }, ports: UserLoginPorts): Promise<UserLoginResult> {
  const parsed = parseEmailAddress(input.email);
  const found = parsed.outcome === "valid" ? await ports.userRepository.findByEmail(parsed.email) : null;
  const verified = await ports.passwordHasher.verify(input.password, found?.passwordHash ?? null);
  if (!found || !verified) return { outcome: "invalid_credentials" };
  const issued = await ports.sessionTokenCodec.issue();
  const expiresAt = new Date(Date.parse(input.timestamp) + USER_SESSION_LIFETIME_SECONDS * 1000).toISOString();
  await ports.sessionRepository.create({ tokenDigest: issued.tokenDigest, userId: found.user.id, createdAt: input.timestamp, expiresAt });
  return { outcome: "authenticated", token: issued.token, user: found.user, expiresAt };
}
