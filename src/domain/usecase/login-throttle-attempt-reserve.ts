import { accountThrottleKey, ipThrottleKey, type LoginThrottlePolicy } from "../two-factor/login-throttle";
import type { User } from "../user/user";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { LoginThrottleRepository } from "./adapter-interface/repository/login-throttle-repository";
import { userAuditEventRecord } from "./user-audit-event-record";

export type LoginThrottlePorts = { loginThrottleRepository: LoginThrottleRepository; auditEventRepository: AuditEventRepository };

export type LoginThrottleAttempt = {
  fail(user: User | null): Promise<void>;
  release(): Promise<void>;
  succeed(): Promise<void>;
};

export type LoginThrottleAttemptResult = { outcome: "reserved"; attempt: LoginThrottleAttempt } | { outcome: "too_many_attempts"; retryAfterSeconds: number };

export async function loginThrottleAttemptReserve(
  input: { email: string; clientIp: string; tenantId: string | null; timestamp: string },
  policy: LoginThrottlePolicy,
  ports: LoginThrottlePorts,
): Promise<LoginThrottleAttemptResult> {
  const current = Date.parse(input.timestamp);
  const accountScope = { scopeKey: accountThrottleKey(input.email), maxFailures: policy.accountMaxFailures };
  const ipScope = { scopeKey: ipThrottleKey(input.clientIp), maxFailures: policy.ipMaxFailures };
  const reserved: (typeof accountScope)[] = [];
  const releaseAll = async (clearAccountFailures: boolean) => {
    for (const scope of reserved)
      await ports.loginThrottleRepository.releaseAttempt({ ...scope, clearFailures: clearAccountFailures && scope === accountScope });
  };
  for (const scope of [accountScope, ipScope]) {
    const reservation = await ports.loginThrottleRepository.reserveAttempt({
      ...scope,
      tenantId: input.tenantId,
      timestamp: input.timestamp,
      windowStartCutoff: new Date(current - policy.windowSeconds * 1000).toISOString(),
    });
    if (reservation.outcome === "blocked") {
      await releaseAll(false);
      return {
        outcome: "too_many_attempts",
        retryAfterSeconds: reservation.lockedUntil ? Math.ceil((Date.parse(reservation.lockedUntil) - current) / 1000) : policy.lockSeconds,
      };
    }
    reserved.push(scope);
  }
  return {
    outcome: "reserved",
    attempt: {
      async fail(user) {
        let newlyLocked = false;
        for (const scope of reserved) {
          const lock = await ports.loginThrottleRepository.lockWhenExhausted({
            ...scope,
            lockedUntil: new Date(current + policy.lockSeconds * 1000).toISOString(),
          });
          newlyLocked = newlyLocked || lock.newlyLocked;
        }
        if (newlyLocked && user)
          await userAuditEventRecord(ports.auditEventRepository, {
            user,
            action: "auth.login_throttled",
            targetPath: "/api/auth/login",
            status: 429,
            timestamp: input.timestamp,
          });
      },
      release: () => releaseAll(false),
      succeed: () => releaseAll(true),
    },
  };
}
