import type { LoginThrottlePolicy } from "../two-factor/login-throttle";
import type { User } from "../user/user";
import type { RecoveryCodeCodec } from "./adapter-interface/recovery-code-codec";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import { type LoginThrottlePorts, loginThrottleAttemptReserve } from "./login-throttle-attempt-reserve";
import { type TwoFactorCodePorts, twoFactorCodeMatch } from "./two-factor-code-match";
import { twoFactorRecoveryCodeIssue } from "./two-factor-recovery-code-issue";
import { userAuditEventRecord } from "./user-audit-event-record";

export type TwoFactorRecoveryCodeRegenerateResult =
  | { outcome: "regenerated"; recoveryCodes: string[] }
  | { outcome: "too_many_attempts"; retryAfterSeconds: number }
  | { outcome: "not_enabled" | "invalid_code" | "secret_unreadable" };

export async function twoFactorRecoveryCodeRegenerate(
  input: { user: User; code: string | null; clientIp: string; timestamp: string },
  policy: LoginThrottlePolicy,
  ports: TwoFactorCodePorts & LoginThrottlePorts & { userTwoFactorRepository: UserTwoFactorRepository; recoveryCodeCodec: RecoveryCodeCodec },
): Promise<TwoFactorRecoveryCodeRegenerateResult> {
  const factor = await ports.userTwoFactorRepository.findByUserId(input.user.id);
  if (!factor?.enabledAt) return { outcome: "not_enabled" };
  const reservation = await loginThrottleAttemptReserve(
    { email: input.user.email, clientIp: input.clientIp, tenantId: input.user.tenantId, timestamp: input.timestamp },
    policy,
    ports,
  );
  if (reservation.outcome === "too_many_attempts") return reservation;
  const match = await twoFactorCodeMatch({ factor, code: input.code, timestamp: input.timestamp }, ports);
  if (match.outcome === "secret_unreadable") {
    await reservation.attempt.release();
    return { outcome: "secret_unreadable" };
  }
  if (match.outcome !== "matched" || !(await ports.userTwoFactorRepository.advanceLastUsedStep(input.user.id, match.step, input.timestamp))) {
    await reservation.attempt.fail(input.user);
    return { outcome: "invalid_code" };
  }
  const recoveryCodes = await twoFactorRecoveryCodeIssue(ports.recoveryCodeCodec);
  await ports.userTwoFactorRepository.replaceRecoveryCodes(input.user.id, recoveryCodes.records, input.timestamp);
  await reservation.attempt.release();
  await userAuditEventRecord(ports.auditEventRepository, {
    user: input.user,
    action: "auth.two_factor.recovery_codes_regenerate",
    targetPath: "/api/two-factor/recovery-codes",
    status: 200,
    timestamp: input.timestamp,
  });
  return { outcome: "regenerated", recoveryCodes: recoveryCodes.codes };
}
