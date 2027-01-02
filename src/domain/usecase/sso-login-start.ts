import { ssoIssuer } from "../tenant/tenant-sso-connection";
import { SSO_LOGIN_ATTEMPT_LIFETIME_SECONDS } from "../tenant/tenant-sso-login-attempt";
import type { OidcClient } from "./adapter-interface/oidc-client";
import type { TenantSsoConnectionRepository } from "./adapter-interface/repository/tenant-sso-connection-repository";
import type { TenantSsoLoginAttemptRepository } from "./adapter-interface/repository/tenant-sso-login-attempt-repository";
import type { SsoLoginSecretGenerator } from "./adapter-interface/sso-login-secrets";
export function startSsoLogin(
  input: { tenantId: string; redirectUri: string; timestamp: string },
  ports: {
    connectionRepository: Pick<TenantSsoConnectionRepository, "findByTenantId">;
    loginAttemptRepository: { create(attempt: Parameters<TenantSsoLoginAttemptRepository["create"]>[0]): Promise<unknown> };
    oidcClient: Pick<OidcClient, "resolveAuthorizationEndpoint">;
    loginSecrets: SsoLoginSecretGenerator;
  },
): Promise<{ outcome: "redirect"; location: string; state: string }>;
export async function startSsoLogin(
  input: { tenantId: string; redirectUri: string; timestamp: string },
  ports: {
    connectionRepository: Pick<TenantSsoConnectionRepository, "findByTenantId">;
    loginAttemptRepository: { create(attempt: Parameters<TenantSsoLoginAttemptRepository["create"]>[0]): Promise<unknown> };
    oidcClient: Pick<OidcClient, "resolveAuthorizationEndpoint">;
    loginSecrets: SsoLoginSecretGenerator;
  },
): Promise<{ outcome: "redirect"; location: string; state: string } | { outcome: "not_configured" }> {
  const connection = await ports.connectionRepository.findByTenantId(input.tenantId);
  if (!connection) return { outcome: "not_configured" };
  const secrets = await ports.loginSecrets.issue();
  const expiresAt = new Date(Date.parse(input.timestamp) + SSO_LOGIN_ATTEMPT_LIFETIME_SECONDS * 1000).toISOString();
  await ports.loginAttemptRepository.create({
    stateDigest: secrets.stateDigest,
    tenantId: input.tenantId,
    nonce: secrets.nonce,
    codeVerifier: secrets.codeVerifier,
    createdAt: input.timestamp,
    expiresAt,
  });
  const endpoint = await ports.oidcClient.resolveAuthorizationEndpoint(ssoIssuer(connection));
  const url = new URL(endpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: connection.clientId,
    redirect_uri: input.redirectUri,
    scope: "openid email",
    state: secrets.state,
    nonce: secrets.nonce,
    code_challenge: secrets.codeChallenge,
    code_challenge_method: "S256",
  }).toString();
  return { outcome: "redirect", location: url.toString(), state: secrets.state };
}
