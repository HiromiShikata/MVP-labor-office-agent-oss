import type { TenantSsoLoginAttempt } from "../../../tenant/tenant-sso-login-attempt";
export interface TenantSsoLoginAttemptRepository {
  create(attempt: TenantSsoLoginAttempt): Promise<void>;
  consume(stateDigest: string): Promise<TenantSsoLoginAttempt | null>;
}
