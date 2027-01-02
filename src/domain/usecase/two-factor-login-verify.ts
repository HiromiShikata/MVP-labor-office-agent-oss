import type { LoginThrottlePolicy } from "../two-factor/login-throttle";
import type { User } from "../user/user";
import type { RecoveryCodeCodec } from "./adapter-interface/recovery-code-codec";
import type { TwoFactorLoginChallengeRepository } from "./adapter-interface/repository/two-factor-login-challenge-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
import { type LoginThrottlePorts, loginThrottleAttemptReserve } from "./login-throttle-attempt-reserve";
import { type TwoFactorCodePorts, twoFactorCodeMatch } from "./two-factor-code-match";
import { userAuditEventRecord } from "./user-audit-event-record";
import { userSessionIssue } from "./user-session-issue";

export type TwoFactorLoginVerifyPorts = TwoFactorCodePorts &
  LoginThrottlePorts & {
    userRepository: Pick<UserRepository, "findById">;
    userTwoFactorRepository: UserTwoFactorRepository;
    challengeRepository: TwoFactorLoginChallengeRepository;
    sessionRepository: UserSessionRepository;
    sessionTokenCodec: UserSessionTokenCodec;
    recoveryCodeCodec: RecoveryCodeCodec;
  };

export type TwoFactorLoginVerifyResult =
  | { outcome: "authenticated"; token: string; user: User }
  | { outcome: "too_many_attempts"; retryAfterSeconds: number }
  | { outcome: "invalid_challenge" | "invalid_code" | "secret_unreadable" };

export async function twoFactorLoginVerify(
  input: { challengeToken: string; code: string | null; recoveryCode: string | null; clientIp: string; timestamp: string },
  policy: LoginThrottlePolicy,
  ports: TwoFactorLoginVerifyPorts,
): Promise<TwoFactorLoginVerifyResult> {
  const tokenDigest = await ports.sessionTokenCodec.digest(input.challengeToken);
  const challenge = await ports.challengeRepository.findByTokenDigest(tokenDigest);
  if (!challenge || challenge.consumedAt || Date.parse(challenge.expiresAt) <= Date.parse(input.timestamp)) return { outcome: "invalid_challenge" };
  const user = await ports.userRepository.findById(challenge.userId);
  if (!user) return { outcome: "invalid_challenge" };
  const reservation = await loginThrottleAttemptReserve(
    { email: user.email, clientIp: input.clientIp, tenantId: user.tenantId, timestamp: input.timestamp },
    policy,
    ports,
  );
  if (reservation.outcome === "too_many_attempts") return reservation;
  const rejectCode = async () => {
    await reservation.attempt.fail(user);
    return { outcome: "invalid_code" as const };
  };
  const factor = await ports.userTwoFactorRepository.findByUserId(user.id);
  if (!factor?.enabledAt) return rejectCode();
  const match = await twoFactorCodeMatch({ factor, code: input.code, timestamp: input.timestamp }, ports);
  if (match.outcome === "secret_unreadable") {
    await reservation.attempt.release();
    return { outcome: "secret_unreadable" };
  }
  const recoveryDigest = match.outcome === "unmatched" && input.recoveryCode !== null ? await ports.recoveryCodeCodec.digest(input.recoveryCode) : null;
  if (match.outcome === "unmatched") {
    if (recoveryDigest === null || !(await ports.userTwoFactorRepository.hasUnusedRecoveryCode(user.id, recoveryDigest))) return rejectCode();
  }
  if (!(await ports.challengeRepository.consume(tokenDigest, input.timestamp))) {
    await reservation.attempt.release();
    return { outcome: "invalid_challenge" };
  }
  const claimed =
    match.outcome === "matched"
      ? await ports.userTwoFactorRepository.advanceLastUsedStep(user.id, match.step, input.timestamp)
      : recoveryDigest !== null && (await ports.userTwoFactorRepository.consumeRecoveryCode(user.id, recoveryDigest, input.timestamp));
  if (!claimed) return rejectCode();
  const session = await userSessionIssue({ userId: user.id, timestamp: input.timestamp }, ports);
  await reservation.attempt.succeed();
  if (match.outcome === "unmatched")
    await userAuditEventRecord(ports.auditEventRepository, {
      user,
      action: "auth.two_factor.recovery_code_use",
      targetPath: "/api/auth/login/two-factor",
      status: 200,
      timestamp: input.timestamp,
    });
  await userAuditEventRecord(ports.auditEventRepository, {
    user,
    action: "auth.login",
    targetPath: "/api/auth/login",
    status: 200,
    timestamp: input.timestamp,
  });
  return { outcome: "authenticated", token: session.token, user };
}
