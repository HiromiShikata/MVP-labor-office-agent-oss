import type { LoginThrottlePolicy } from "../two-factor/login-throttle";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { type LoginThrottlePorts, loginThrottleAttemptReserve } from "./login-throttle-attempt-reserve";
import { userAuditEventRecord } from "./user-audit-event-record";
import { type UserLoginPorts, type UserLoginResult, userLogin } from "./user-login";

export type UserLoginWithThrottlePorts = Required<UserLoginPorts> & LoginThrottlePorts & { userRepository: Pick<UserRepository, "findByEmail"> };

export type UserLoginWithThrottleResult = UserLoginResult | { outcome: "too_many_attempts"; retryAfterSeconds: number } | { outcome: "audit_write_failed" };

export async function userLoginWithThrottle(
  input: { email: string; password: string; clientIp: string; timestamp: string },
  policy: LoginThrottlePolicy,
  ports: UserLoginWithThrottlePorts,
): Promise<UserLoginWithThrottleResult> {
  const found = await ports.userRepository.findByEmail(input.email.trim().toLowerCase());
  const reservation = await loginThrottleAttemptReserve({ ...input, tenantId: found?.user.tenantId ?? null }, policy, ports);
  if (reservation.outcome === "too_many_attempts") return reservation;
  const result = await userLogin(input, ports);
  if (result.outcome === "invalid_credentials") {
    await reservation.attempt.fail(found?.user ?? null);
    return result;
  }
  if (result.outcome === "two_factor_required") {
    await reservation.attempt.release();
    return result;
  }
  await reservation.attempt.succeed();
  try {
    await userAuditEventRecord(ports.auditEventRepository, {
      user: result.user,
      action: "auth.login",
      targetPath: "/api/auth/login",
      status: 200,
      timestamp: input.timestamp,
    });
  } catch (error) {
    console.error("audit_write_failed", { userId: result.user.id }, error);
    return { outcome: "audit_write_failed" };
  }
  return result;
}
