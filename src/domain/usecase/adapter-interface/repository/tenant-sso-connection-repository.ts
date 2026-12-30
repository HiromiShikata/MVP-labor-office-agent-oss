import type { TenantSsoConnection } from "../../../tenant/tenant-sso-connection";
export interface TenantSsoConnectionRepository {
  findByTenantId(tenantId: string): Promise<TenantSsoConnection | null>;
  findClientSecretCiphertextByTenantId(tenantId: string): Promise<string | null>;
  upsert(connection: TenantSsoConnection, clientSecretCiphertext: string): Promise<void>;
}
