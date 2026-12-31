import type { User } from "../user/user";
import type { TenantRepository } from "./adapter-interface/repository/tenant-repository";
export async function listTenants(ports: { tenantRepository: TenantRepository }, input: { actor: User }) {
  if (input.actor.role !== "SuperAdmin") return { ok: false as const, error: "forbidden" as const };
  return { ok: true as const, tenants: await ports.tenantRepository.listTenantSummaries() };
}
