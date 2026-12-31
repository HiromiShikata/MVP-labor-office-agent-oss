export const SSO_LOGIN_ATTEMPT_LIFETIME_SECONDS = 600;
export type TenantSsoLoginAttempt = {
  stateDigest: string;
  tenantId: string;
  nonce: string;
  codeVerifier: string;
  createdAt: string;
  expiresAt: string;
};
