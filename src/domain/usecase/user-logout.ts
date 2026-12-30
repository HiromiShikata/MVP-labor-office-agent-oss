import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
export async function userLogout(
  input: { token: string },
  ports: { sessionRepository: UserSessionRepository; sessionTokenCodec: UserSessionTokenCodec },
): Promise<void> {
  await ports.sessionRepository.deleteByTokenDigest(await ports.sessionTokenCodec.digest(input.token));
}
