import type { User } from "../user/user";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
export type UserSessionResolvePorts = {
  userRepository: Pick<UserRepository, "findById">;
  sessionRepository: UserSessionRepository;
  sessionTokenCodec: UserSessionTokenCodec;
};
export async function userSessionResolve(input: { token: string | null; timestamp: string }, ports: UserSessionResolvePorts): Promise<User | null> {
  if (input.token === null) return null;
  const session = await ports.sessionRepository.findByTokenDigest(await ports.sessionTokenCodec.digest(input.token));
  if (!session || Date.parse(session.expiresAt) <= Date.parse(input.timestamp)) return null;
  return ports.userRepository.findById(session.userId);
}
