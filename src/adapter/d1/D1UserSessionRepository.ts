import type { UserSessionRepository } from "../../domain/usecase/adapter-interface/repository/user-session-repository";
import type { UserSession } from "../../domain/user/user-session";
export class D1UserSessionRepository implements UserSessionRepository {
  constructor(private readonly db: D1Database) {}
  async create(session: UserSession) {
    await this.db
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .bind(session.tokenDigest, session.userId, session.createdAt, session.expiresAt)
      .run();
  }
  async findByTokenDigest(tokenDigest: string) {
    return this.db
      .prepare("SELECT token_digest,user_id,created_at,expires_at FROM user_sessions WHERE token_digest=?")
      .bind(tokenDigest)
      .first<{ token_digest: string; user_id: string; created_at: string; expires_at: string }>()
      .then((row) => (row ? { tokenDigest: row.token_digest, userId: row.user_id, createdAt: row.created_at, expiresAt: row.expires_at } : null));
  }
  async deleteByTokenDigest(tokenDigest: string) {
    await this.db.prepare("DELETE FROM user_sessions WHERE token_digest=?").bind(tokenDigest).run();
  }
}
