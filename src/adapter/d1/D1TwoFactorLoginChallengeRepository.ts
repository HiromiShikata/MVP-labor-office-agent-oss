import type { TwoFactorLoginChallenge } from "../../domain/two-factor/two-factor";
import type { TwoFactorLoginChallengeRepository } from "../../domain/usecase/adapter-interface/repository/two-factor-login-challenge-repository";

type Row = { token_digest: string; user_id: string; created_at: string; expires_at: string; consumed_at: string | null };

export class D1TwoFactorLoginChallengeRepository implements TwoFactorLoginChallengeRepository {
  constructor(private readonly db: D1Database) {}

  async create(challenge: TwoFactorLoginChallenge) {
    await this.db
      .prepare("INSERT INTO two_factor_login_challenges(token_digest,user_id,expires_at,created_at) VALUES(?,?,?,?)")
      .bind(challenge.tokenDigest, challenge.userId, challenge.expiresAt, challenge.createdAt)
      .run();
  }

  async findByTokenDigest(tokenDigest: string) {
    const row = await this.db
      .prepare("SELECT token_digest,user_id,created_at,expires_at,consumed_at FROM two_factor_login_challenges WHERE token_digest=?")
      .bind(tokenDigest)
      .first<Row>();
    return row
      ? { tokenDigest: row.token_digest, userId: row.user_id, createdAt: row.created_at, expiresAt: row.expires_at, consumedAt: row.consumed_at }
      : null;
  }

  async consume(tokenDigest: string, timestamp: string) {
    const result = await this.db
      .prepare("UPDATE two_factor_login_challenges SET consumed_at=? WHERE token_digest=? AND consumed_at IS NULL AND expires_at>?")
      .bind(timestamp, tokenDigest, timestamp)
      .run();
    return result.meta.changes === 1;
  }
}
