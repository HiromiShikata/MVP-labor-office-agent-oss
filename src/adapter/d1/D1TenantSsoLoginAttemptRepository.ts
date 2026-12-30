import type { TenantSsoLoginAttempt } from "../../domain/tenant/tenant-sso-login-attempt";
import type { TenantSsoLoginAttemptRepository } from "../../domain/usecase/adapter-interface/repository/tenant-sso-login-attempt-repository";

type AttemptRow = { state_digest: string; tenant_id: string; nonce: string; code_verifier: string; created_at: string; expires_at: string };
const map = (row: AttemptRow): TenantSsoLoginAttempt => ({
  stateDigest: row.state_digest,
  tenantId: row.tenant_id,
  nonce: row.nonce,
  codeVerifier: row.code_verifier,
  createdAt: row.created_at,
  expiresAt: row.expires_at,
});
export class D1TenantSsoLoginAttemptRepository implements TenantSsoLoginAttemptRepository {
  constructor(private readonly db: D1Database) {}
  async create(attempt: TenantSsoLoginAttempt) {
    await this.db
      .prepare("INSERT INTO tenant_sso_login_attempts(state_digest,tenant_id,nonce,code_verifier,created_at,expires_at) VALUES(?,?,?,?,?,?)")
      .bind(attempt.stateDigest, attempt.tenantId, attempt.nonce, attempt.codeVerifier, attempt.createdAt, attempt.expiresAt)
      .run();
  }
  async consume(stateDigest: string) {
    const row = await this.db
      .prepare("DELETE FROM tenant_sso_login_attempts WHERE state_digest=? RETURNING state_digest,tenant_id,nonce,code_verifier,created_at,expires_at")
      .bind(stateDigest)
      .first<AttemptRow>();
    return row ? map(row) : null;
  }
}
