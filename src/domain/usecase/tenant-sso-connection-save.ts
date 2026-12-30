import { checkPermissionScope } from "../role/check-permission-scope";
import type { PermissionScope } from "../role/permission-scope";
import type { SsoProvider, TenantSsoConnection } from "../tenant/tenant-sso-connection";
import { SSO_PROVIDERS } from "../tenant/tenant-sso-connection";
import type { User } from "../user/user";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { SecretBox } from "./adapter-interface/secret-box";
export type SaveTenantSsoConnectionResult =
  | { outcome: "saved"; connection: TenantSsoConnection }
  | { outcome: "forbidden" }
  | {
      outcome: "invalid_input";
      reason:
        | "provider_invalid"
        | "client_id_empty"
        | "client_secret_empty"
        | "microsoft_tenant_id_required"
        | "microsoft_tenant_id_not_allowed"
        | "email_domain_invalid";
    };
export async function saveTenantSsoConnection(
  input: {
    actor: User;
    tenantId: string;
    grantedScopes: readonly PermissionScope[];
    provider: SsoProvider;
    clientId: string;
    clientSecret: string;
    microsoftTenantId: string | null;
    allowedEmailDomain: string;
    timestamp: string;
  },
  ports: {
    connectionRepository: { upsert(connection: TenantSsoConnection, clientSecretCiphertext: string): Promise<unknown> };
    secretBox: Pick<SecretBox, "seal">;
    auditEventRepository: { create(event: Parameters<AuditEventRepository["create"]>[0]): Promise<unknown> };
    newId: () => string;
  },
): Promise<SaveTenantSsoConnectionResult> {
  if (
    checkPermissionScope({ user: input.actor, grantedScopes: input.grantedScopes, requiredScope: "user-and-role" }) === "denied" ||
    input.actor.tenantId !== input.tenantId
  )
    return { outcome: "forbidden" };
  if (!SSO_PROVIDERS.includes(input.provider)) return { outcome: "invalid_input", reason: "provider_invalid" };
  const clientId = input.clientId.trim();
  const clientSecret = input.clientSecret.trim();
  if (!clientId) return { outcome: "invalid_input", reason: "client_id_empty" };
  if (!clientSecret) return { outcome: "invalid_input", reason: "client_secret_empty" };
  if (input.provider === "microsoft" && !input.microsoftTenantId) return { outcome: "invalid_input", reason: "microsoft_tenant_id_required" };
  if (input.provider === "google" && input.microsoftTenantId !== null) return { outcome: "invalid_input", reason: "microsoft_tenant_id_not_allowed" };
  const allowedEmailDomain = input.allowedEmailDomain.trim().toLowerCase();
  if (!/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(allowedEmailDomain)) return { outcome: "invalid_input", reason: "email_domain_invalid" };
  const connection: TenantSsoConnection = {
    tenantId: input.tenantId,
    provider: input.provider,
    clientId,
    microsoftTenantId: input.microsoftTenantId,
    allowedEmailDomain,
    updatedAt: input.timestamp,
  };
  await ports.connectionRepository.upsert(connection, await ports.secretBox.seal(clientSecret));
  await ports.auditEventRepository.create({
    id: ports.newId(),
    tenantId: input.tenantId,
    actorUserId: input.actor.id,
    action: "sso.connection.save",
    targetPath: "/api/tenant/sso-connection",
    status: 200,
    occurredAt: input.timestamp,
  });
  return { outcome: "saved", connection };
}
