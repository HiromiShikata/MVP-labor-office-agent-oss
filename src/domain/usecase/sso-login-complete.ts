import { ssoIssuer } from "../tenant/tenant-sso-connection";
import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import { USER_SESSION_LIFETIME_SECONDS } from "../user/user-session";
import type { OidcCodeExchangeInput } from "./adapter-interface/oidc-client";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { TenantSsoConnectionRepository } from "./adapter-interface/repository/tenant-sso-connection-repository";
import type { TenantSsoLoginAttemptRepository } from "./adapter-interface/repository/tenant-sso-login-attempt-repository";
import type { UserSessionRepository } from "./adapter-interface/repository/user-session-repository";
import type { SecretBox } from "./adapter-interface/secret-box";
import type { SsoLoginSecretGenerator } from "./adapter-interface/sso-login-secrets";
import type { UserSessionTokenCodec } from "./adapter-interface/user-session-token-codec";
export type SsoLoginCompleteResult =
  | { outcome: "authenticated"; token: string; user: User; expiresAt: string }
  | {
      outcome: "rejected";
      reason:
        | "state_invalid"
        | "state_expired"
        | "code_missing"
        | "token_rejected"
        | "email_missing"
        | "email_not_verified"
        | "email_domain_mismatch"
        | "user_not_found_in_tenant";
    };
export async function completeSsoLogin(
  input: { state: string | null; bindingState: string | null; code: string | null; redirectUri: string; timestamp: string },
  ports: {
    loginAttemptRepository: Pick<TenantSsoLoginAttemptRepository, "consume">;
    connectionRepository: Pick<TenantSsoConnectionRepository, "findByTenantId" | "findClientSecretCiphertextByTenantId">;
    secretBox: Pick<SecretBox, "open">;
    oidcClient: {
      exchangeCode(
        input: OidcCodeExchangeInput,
      ): Promise<{ outcome: "verified"; identity: Record<string, unknown> } | { outcome: "rejected"; reason: "token_request_failed" | "invalid_id_token" }>;
    };
    loginSecrets: Pick<SsoLoginSecretGenerator, "digest">;
    userRepository: { findByEmail(email: string): Promise<User | { user: User } | null> };
    sessionRepository: { create(session: Parameters<UserSessionRepository["create"]>[0]): Promise<unknown> };
    sessionTokenCodec: Pick<UserSessionTokenCodec, "issue">;
    auditEventRepository: { create(event: Parameters<AuditEventRepository["create"]>[0]): Promise<unknown> };
    newId: () => string;
  },
): Promise<SsoLoginCompleteResult> {
  if (input.state === null || input.bindingState !== input.state) return { outcome: "rejected", reason: "state_invalid" };
  const attempt = await ports.loginAttemptRepository.consume(await ports.loginSecrets.digest(input.state));
  if (!attempt) return { outcome: "rejected", reason: "state_invalid" };
  if (Date.parse(attempt.expiresAt) <= Date.parse(input.timestamp)) return { outcome: "rejected", reason: "state_expired" };
  if (input.code === null) return { outcome: "rejected", reason: "code_missing" };
  const connection = await ports.connectionRepository.findByTenantId(attempt.tenantId);
  const ciphertext = await ports.connectionRepository.findClientSecretCiphertextByTenantId(attempt.tenantId);
  if (!connection || ciphertext === null) return { outcome: "rejected", reason: "state_invalid" };
  const issuer = ssoIssuer(connection);
  const exchange = await ports.oidcClient.exchangeCode({
    issuer,
    clientId: connection.clientId,
    clientSecret: await ports.secretBox.open(ciphertext),
    redirectUri: input.redirectUri,
    code: input.code,
    codeVerifier: attempt.codeVerifier,
    expectedNonce: attempt.nonce,
    nowSeconds: Math.floor(Date.parse(input.timestamp) / 1000),
  });
  if (exchange.outcome === "rejected") return { outcome: "rejected", reason: "token_rejected" };
  const email = typeof exchange.identity.email === "string" ? exchange.identity.email : null;
  if (email === null) return { outcome: "rejected", reason: "email_missing" };
  const parsedEmail = parseEmailAddress(email);
  if (parsedEmail.outcome === "invalid") return { outcome: "rejected", reason: "user_not_found_in_tenant" };
  if (connection.provider === "google" && exchange.identity.emailVerified !== true) return { outcome: "rejected", reason: "email_not_verified" };
  if (parsedEmail.email.split("@").pop() !== connection.allowedEmailDomain) return { outcome: "rejected", reason: "email_domain_mismatch" };
  const found = await ports.userRepository.findByEmail(parsedEmail.email);
  const user = found === null ? null : "user" in found ? found.user : found;
  if (!user || user.tenantId !== attempt.tenantId) return { outcome: "rejected", reason: "user_not_found_in_tenant" };
  const issued = await ports.sessionTokenCodec.issue();
  const expiresAt = new Date(Date.parse(input.timestamp) + USER_SESSION_LIFETIME_SECONDS * 1000).toISOString();
  await ports.sessionRepository.create({ tokenDigest: issued.tokenDigest, userId: user.id, createdAt: input.timestamp, expiresAt });
  await ports.auditEventRepository.create({
    id: ports.newId(),
    tenantId: user.tenantId as string,
    actorUserId: user.id,
    action: "auth.sso_login",
    targetPath: "/api/auth/sso/callback",
    status: 200,
    occurredAt: input.timestamp,
  });
  return { outcome: "authenticated", token: issued.token, user, expiresAt };
}
