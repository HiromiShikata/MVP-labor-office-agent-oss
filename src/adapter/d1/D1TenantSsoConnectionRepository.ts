import type { TenantSsoConnection } from "../../domain/tenant/tenant-sso-connection";
import type { TenantSsoConnectionRepository } from "../../domain/usecase/adapter-interface/repository/tenant-sso-connection-repository";

type ConnectionRow = {
  tenant_id: string;
  provider: "google" | "microsoft";
  client_id: string;
  client_secret_ciphertext: string;
  microsoft_tenant_id: string | null;
  allowed_email_domain: string;
  updated_at: string;
};
const map = (row: ConnectionRow): TenantSsoConnection => ({
  tenantId: row.tenant_id,
  provider: row.provider,
  clientId: row.client_id,
  microsoftTenantId: row.microsoft_tenant_id,
  allowedEmailDomain: row.allowed_email_domain,
  updatedAt: row.updated_at,
});
export class D1TenantSsoConnectionRepository implements TenantSsoConnectionRepository {
  constructor(private readonly db: D1Database) {}
  async findByTenantId(tenantId: string) {
    const row = await this.db
      .prepare(
        "SELECT tenant_id,provider,client_id,client_secret_ciphertext,microsoft_tenant_id,allowed_email_domain,updated_at FROM tenant_sso_connections WHERE tenant_id=?",
      )
      .bind(tenantId)
      .first<ConnectionRow>();
    return row ? map(row) : null;
  }
  async findClientSecretCiphertextByTenantId(tenantId: string) {
    const row = await this.db
      .prepare("SELECT client_secret_ciphertext FROM tenant_sso_connections WHERE tenant_id=?")
      .bind(tenantId)
      .first<{ client_secret_ciphertext: string }>();
    return row?.client_secret_ciphertext ?? null;
  }
  async upsert(connection: TenantSsoConnection, clientSecretCiphertext: string) {
    await this.db
      .prepare(
        "INSERT INTO tenant_sso_connections(tenant_id,provider,client_id,client_secret_ciphertext,microsoft_tenant_id,allowed_email_domain,updated_at) VALUES(?,?,?,?,?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET provider=excluded.provider,client_id=excluded.client_id,client_secret_ciphertext=excluded.client_secret_ciphertext,microsoft_tenant_id=excluded.microsoft_tenant_id,allowed_email_domain=excluded.allowed_email_domain,updated_at=excluded.updated_at",
      )
      .bind(
        connection.tenantId,
        connection.provider,
        connection.clientId,
        clientSecretCiphertext,
        connection.microsoftTenantId,
        connection.allowedEmailDomain,
        connection.updatedAt,
      )
      .run();
  }
}
