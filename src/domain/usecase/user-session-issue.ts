import { USER_SESSION_LIFETIME_SECONDS } from "../user/user-session";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";

export async function userSessionIssue(
  input: { userId: string; timestamp: string },
  ports: { sessionRepository: UserSessionRepository; sessionTokenCodec: UserSessionTokenCodec },
) {
  const issued = await ports.sessionTokenCodec.issue();
  const expiresAt = new Date(Date.parse(input.timestamp) + USER_SESSION_LIFETIME_SECONDS * 1000).toISOString();
  await ports.sessionRepository.create({ tokenDigest: issued.tokenDigest, userId: input.userId, createdAt: input.timestamp, expiresAt });
  return { token: issued.token, expiresAt };
}
