import type { LoginThrottleRepository } from "../../domain/usecase/adapter-interface/repository/login-throttle-repository";

const expired = "((locked_until IS NOT NULL AND locked_until<=?3) OR (locked_until IS NULL AND window_started_at<?4))";

const reserveStatement = `INSERT INTO login_throttle_counters(scope_key,tenant_id,failure_count,window_started_at,locked_until)
VALUES(?1,?2,1,?3,NULL)
ON CONFLICT(scope_key) DO UPDATE SET
failure_count=CASE WHEN ${expired} THEN 1 ELSE failure_count+1 END,
window_started_at=CASE WHEN ${expired} THEN ?3 ELSE window_started_at END,
locked_until=CASE WHEN ${expired} THEN NULL ELSE locked_until END
WHERE ${expired} OR (locked_until IS NULL AND failure_count<?5)
RETURNING scope_key`;

export class D1LoginThrottleRepository implements LoginThrottleRepository {
  constructor(private readonly db: D1Database) {}

  async reserveAttempt(input: Parameters<LoginThrottleRepository["reserveAttempt"]>[0]) {
    const reserved = await this.db
      .prepare(reserveStatement)
      .bind(input.scopeKey, input.tenantId, input.timestamp, input.windowStartCutoff, input.maxFailures)
      .first<{ scope_key: string }>();
    if (reserved) return { outcome: "reserved" as const };
    const row = await this.db
      .prepare("SELECT locked_until FROM login_throttle_counters WHERE scope_key=?")
      .bind(input.scopeKey)
      .first<{ locked_until: string | null }>();
    return { outcome: "blocked" as const, lockedUntil: row?.locked_until ?? null };
  }

  async lockWhenExhausted(input: Parameters<LoginThrottleRepository["lockWhenExhausted"]>[0]) {
    const row = await this.db
      .prepare("UPDATE login_throttle_counters SET locked_until=? WHERE scope_key=? AND failure_count>=? AND locked_until IS NULL RETURNING scope_key")
      .bind(input.lockedUntil, input.scopeKey, input.maxFailures)
      .first<{ scope_key: string }>();
    return { newlyLocked: row !== null };
  }

  async releaseAttempt(input: Parameters<LoginThrottleRepository["releaseAttempt"]>[0]) {
    await this.db.batch([
      this.db
        .prepare(
          "UPDATE login_throttle_counters SET failure_count=CASE WHEN ?1 THEN 0 ELSE MAX(failure_count-1,0) END,locked_until=CASE WHEN ?1 OR failure_count-1<?2 THEN NULL ELSE locked_until END WHERE scope_key=?3",
        )
        .bind(input.clearFailures ? 1 : 0, input.maxFailures, input.scopeKey),
      this.db.prepare("DELETE FROM login_throttle_counters WHERE scope_key=? AND failure_count=0").bind(input.scopeKey),
    ]);
  }
}
