import { checkPermissionScope } from "../role/check-permission-scope";
import type { PermissionScope } from "../role/permission-scope";
import type { User } from "../user/user";
import type { TenantSsoConnectionRepository } from "./adapter-interface/repository/tenant-sso-connection-repository";
export async function findTenantSsoConnection(
  input: { actor: User; tenantId: string; grantedScopes: readonly PermissionScope[] },
  ports: { connectionRepository: Pick<TenantSsoConnectionRepository, "findByTenantId"> },
): Promise<
  | { outcome: "found"; connection: Awaited<ReturnType<TenantSsoConnectionRepository["findByTenantId"]>> & object }
  | { outcome: "not_configured" }
  | { outcome: "forbidden" }
> {
  if (
    checkPermissionScope({ user: input.actor, grantedScopes: input.grantedScopes, requiredScope: "user-and-role" }) === "denied" ||
    input.actor.tenantId !== input.tenantId
  )
    return { outcome: "forbidden" };
  const connection = await ports.connectionRepository.findByTenantId(input.tenantId);
  return connection ? { outcome: "found", connection } : { outcome: "not_configured" };
}
