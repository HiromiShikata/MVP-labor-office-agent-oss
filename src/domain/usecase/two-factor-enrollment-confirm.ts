import type { User } from "../user/user";
import type { RecoveryCodeCodec } from "./adapter-interface/recovery-code-codec";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { UserTwoFactorRepository } from "./adapter-interface/repository/user-two-factor-repository";
import { type TwoFactorCodePorts, twoFactorCodeMatch } from "./two-factor-code-match";
import { twoFactorRecoveryCodeIssue } from "./two-factor-recovery-code-issue";
import { userAuditEventRecord } from "./user-audit-event-record";

export async function twoFactorEnrollmentConfirm(
  input: { user: User; code: string | null; timestamp: string },
  ports: TwoFactorCodePorts & {
    userTwoFactorRepository: UserTwoFactorRepository;
    recoveryCodeCodec: RecoveryCodeCodec;
    auditEventRepository: AuditEventRepository;
  },
): Promise<{ outcome: "confirmed"; recoveryCodes: string[] } | { outcome: "not_pending" | "invalid_code" | "secret_unreadable" }> {
  const factor = await ports.userTwoFactorRepository.findByUserId(input.user.id);
  if (!factor || factor.enabledAt) return { outcome: "not_pending" };
  const match = await twoFactorCodeMatch({ factor, code: input.code, timestamp: input.timestamp }, ports);
  if (match.outcome === "secret_unreadable") return { outcome: "secret_unreadable" };
  if (match.outcome === "unmatched") return { outcome: "invalid_code" };
  const recoveryCodes = await twoFactorRecoveryCodeIssue(ports.recoveryCodeCodec);
  const enabled = await ports.userTwoFactorRepository.enable({
    userId: input.user.id,
    secretCiphertext: factor.secretCiphertext,
    usedStep: match.step,
    recoveryCodes: recoveryCodes.records,
    timestamp: input.timestamp,
  });
  if (!enabled) return { outcome: "not_pending" };
  await userAuditEventRecord(ports.auditEventRepository, {
    user: input.user,
    action: "auth.two_factor.enable",
    targetPath: "/api/two-factor/enrollment/confirm",
    status: 200,
    timestamp: input.timestamp,
  });
  return { outcome: "confirmed", recoveryCodes: recoveryCodes.codes };
}
