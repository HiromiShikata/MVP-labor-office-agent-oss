import type { ClientRepository } from "./adapter-interface/repository/client-repository";
import type { UserClientRepository } from "./adapter-interface/repository/user-client-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
export async function replaceUserClients(
  ports: { userRepository: UserRepository; clientRepository: ClientRepository; userClientRepository: UserClientRepository },
  input: { tenantId: string; userId: string; clientIds: string[] },
) {
  if (!(await ports.userRepository.findByIdInTenant(input.tenantId, input.userId))) return { ok: false as const, error: "user_not_found" as const };
  const clientIds = [...new Set(input.clientIds)];
  for (const clientId of clientIds)
    if ((await ports.clientRepository.findTenantIdByClientId(clientId)) !== input.tenantId) return { ok: false as const, error: "client_not_found" as const };
  await ports.userClientRepository.replaceClientIdsForUser(input.userId, clientIds);
  return { ok: true as const, clientIds };
}
