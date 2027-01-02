import type { LoginThrottlePolicy } from "../two-factor/login-throttle";
import type { User } from "../user/user";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import { type LoginThrottlePorts, loginThrottleAttemptReserve } from "./login-throttle-attempt-reserve";
import { type TwoFactorCodePorts, twoFactorCodeMatch } from "./two-factor-code-match";
import { userAuditEventRecord } from "./user-audit-event-record";

export type TwoFactorDisableResult =
  | { outcome: "disabled" }
  | { outcome: "too_many_attempts"; retryAfterSeconds: number }
  | { outcome: "not_enabled" | "invalid_credentials" | "invalid_code" | "secret_unreadable" };

export async function twoFactorDisable(
  input: { user: User; password: string; code: string | null; clientIp: string; timestamp: string },
  policy: LoginThrottlePolicy,
  ports: TwoFactorCodePorts &
    LoginThrottlePorts & {
      userRepository: Pick<UserRepository, "findByEmail">;
      userTwoFactorRepository: UserTwoFactorRepository;
      passwordHasher: PasswordHasher;
    },
): Promise<TwoFactorDisableResult> {
  const factor = await ports.userTwoFactorRepository.findByUserId(input.user.id);
  if (!factor?.enabledAt) return { outcome: "not_enabled" };
  const reservation = await loginThrottleAttemptReserve(
    { email: input.user.email, clientIp: input.clientIp, tenantId: input.user.tenantId, timestamp: input.timestamp },
    policy,
    ports,
  );
  if (reservation.outcome === "too_many_attempts") return reservation;
  const found = await ports.userRepository.findByEmail(input.user.email);
  const validPassword = await ports.passwordHasher.verify(input.password, found?.passwordHash ?? null);
  const match = await twoFactorCodeMatch({ factor, code: input.code, timestamp: input.timestamp }, ports);
  if (match.outcome === "secret_unreadable") {
    await reservation.attempt.release();
    return { outcome: "secret_unreadable" };
  }
  if (!validPassword || match.outcome !== "matched" || !(await ports.userTwoFactorRepository.advanceLastUsedStep(input.user.id, match.step, input.timestamp))) {
    await reservation.attempt.fail(input.user);
    return { outcome: validPassword ? "invalid_code" : "invalid_credentials" };
  }
  await ports.userTwoFactorRepository.deleteByUserId(input.user.id);
  await reservation.attempt.succeed();
  await userAuditEventRecord(ports.auditEventRepository, {
    user: input.user,
    action: "auth.two_factor.disable",
    targetPath: "/api/two-factor/disable",
    status: 200,
    timestamp: input.timestamp,
  });
  return { outcome: "disabled" };
}
