import type { UserSession } from "../../../user/user-session";
export interface UserSessionRepository {
  create(session: UserSession): Promise<void>;
  findByTokenDigest(tokenDigest: string): Promise<UserSession | null>;
  deleteByTokenDigest(tokenDigest: string): Promise<void>;
}
