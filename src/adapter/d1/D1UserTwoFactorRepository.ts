import type { TwoFactorRecoveryCode } from "../../domain/two-factor/two-factor";
import type { UserTwoFactorRepository } from "../../domain/usecase/adapter-interface/repository/user-two-factor-repository";

type Row = { user_id: string; tenant_id: string | null; secret_ciphertext: string; enabled_at: string | null; last_used_step: number | null };

export class D1UserTwoFactorRepository implements UserTwoFactorRepository {
  constructor(private readonly db: D1Database) {}

  async findByUserId(userId: string) {
    const row = await this.db
      .prepare("SELECT user_id,tenant_id,secret_ciphertext,enabled_at,last_used_step FROM user_two_factors WHERE user_id=?")
      .bind(userId)
      .first<Row>();
    return row
      ? {
          userId: row.user_id,
          tenantId: row.tenant_id,
          secretCiphertext: row.secret_ciphertext,
          enabledAt: row.enabled_at,
          lastUsedStep: row.last_used_step,
        }
      : null;
  }

  async savePending(factor: Parameters<UserTwoFactorRepository["savePending"]>[0]) {
    const result = await this.db
      .prepare(
        "INSERT INTO user_two_factors(user_id,tenant_id,secret_ciphertext,created_at,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET secret_ciphertext=excluded.secret_ciphertext,last_used_step=NULL,updated_at=excluded.updated_at WHERE user_two_factors.enabled_at IS NULL",
      )
      .bind(factor.userId, factor.tenantId, factor.secretCiphertext, factor.timestamp, factor.timestamp)
      .run();
    return result.meta.changes === 1;
  }

  async enable(input: Parameters<UserTwoFactorRepository["enable"]>[0]) {
    const inserts = input.recoveryCodes.map((recoveryCode) =>
      this.db
        .prepare(
          "INSERT INTO user_two_factor_recovery_codes(id,user_id,code_digest,created_at) SELECT ?,user_id,?,? FROM user_two_factors WHERE user_id=? AND secret_ciphertext=? AND enabled_at IS NULL",
        )
        .bind(recoveryCode.id, recoveryCode.codeDigest, input.timestamp, input.userId, input.secretCiphertext),
    );
    const enablement = this.db
      .prepare("UPDATE user_two_factors SET enabled_at=?,last_used_step=?,updated_at=? WHERE user_id=? AND secret_ciphertext=? AND enabled_at IS NULL")
      .bind(input.timestamp, input.usedStep, input.timestamp, input.userId, input.secretCiphertext);
    const results = await this.db.batch([...inserts, enablement]);
    return results[results.length - 1].meta.changes === 1;
  }

  async advanceLastUsedStep(userId: string, step: number, timestamp: string) {
    const result = await this.db
      .prepare(
        "UPDATE user_two_factors SET last_used_step=?,updated_at=? WHERE user_id=? AND enabled_at IS NOT NULL AND (last_used_step IS NULL OR last_used_step<?)",
      )
      .bind(step, timestamp, userId, step)
      .run();
    return result.meta.changes === 1;
  }

  async hasUnusedRecoveryCode(userId: string, codeDigest: string) {
    const row = await this.db
      .prepare("SELECT id FROM user_two_factor_recovery_codes WHERE user_id=? AND code_digest=? AND used_at IS NULL")
      .bind(userId, codeDigest)
      .first<{ id: string }>();
    return row !== null;
  }

  async consumeRecoveryCode(userId: string, codeDigest: string, timestamp: string) {
    const result = await this.db
      .prepare("UPDATE user_two_factor_recovery_codes SET used_at=? WHERE user_id=? AND code_digest=? AND used_at IS NULL")
      .bind(timestamp, userId, codeDigest)
      .run();
    return result.meta.changes === 1;
  }

  async countUnusedRecoveryCodes(userId: string) {
    const row = await this.db
      .prepare("SELECT COUNT(*) AS count FROM user_two_factor_recovery_codes WHERE user_id=? AND used_at IS NULL")
      .bind(userId)
      .first<{ count: number }>();
    return row?.count ?? 0;
  }

  async replaceRecoveryCodes(userId: string, recoveryCodes: TwoFactorRecoveryCode[], timestamp: string) {
    await this.db.batch([
      this.db.prepare("DELETE FROM user_two_factor_recovery_codes WHERE user_id=?").bind(userId),
      ...recoveryCodes.map((recoveryCode) =>
        this.db
          .prepare(
            "INSERT INTO user_two_factor_recovery_codes(id,user_id,code_digest,created_at) SELECT ?,user_id,?,? FROM user_two_factors WHERE user_id=? AND enabled_at IS NOT NULL",
          )
          .bind(recoveryCode.id, recoveryCode.codeDigest, timestamp, userId),
      ),
    ]);
  }

  async deleteByUserId(userId: string) {
    await this.db.batch([
      this.db.prepare("DELETE FROM user_two_factor_recovery_codes WHERE user_id=?").bind(userId),
      this.db.prepare("DELETE FROM user_two_factors WHERE user_id=?").bind(userId),
    ]);
  }
}
