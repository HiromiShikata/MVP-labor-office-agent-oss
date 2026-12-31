import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import type { InitialPasswordGenerator } from "./adapter-interface/initial-password-generator";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { TenantRepository } from "./adapter-interface/repository/tenant-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
export async function createTenant(
  ports: {
    tenantRepository: TenantRepository;
    userRepository: UserRepository;
    passwordHasher: PasswordHasher;
    initialPasswordGenerator: InitialPasswordGenerator;
    auditEventRepository: AuditEventRepository;
  },
  input: { actor: User; name: string; ownerName?: string; ownerEmail: string },
  createdAt: string,
  newId: () => string,
) {
  if (input.actor.role !== "SuperAdmin") return { ok: false as const, error: "forbidden" as const };
  const name = input.name.trim();
  if (!name || name.length > 64) return { ok: false as const, error: "invalid_tenant_name" as const };
  const parsed = parseEmailAddress(input.ownerEmail);
  if (parsed.outcome === "invalid") return { ok: false as const, error: "invalid_owner_email" as const };
  if (await ports.userRepository.findByEmail(parsed.email)) return { ok: false as const, error: "owner_email_taken" as const };
  const tenant = { id: newId(), name, createdAt };
  const owner = { id: newId(), tenantId: tenant.id, name: input.ownerName ?? null, email: parsed.email, role: "Owner" as const, createdAt };
  const initialPassword = ports.initialPasswordGenerator.generate();
  await ports.tenantRepository.createTenantWithOwner({ tenant, owner, ownerPasswordHash: await ports.passwordHasher.hash(initialPassword) });
  await ports.auditEventRepository.create({
    id: newId(),
    tenantId: tenant.id,
    actorUserId: input.actor.id,
    action: "POST /api/tenants",
    targetPath: "/api/tenants",
    status: 201,
    occurredAt: createdAt,
  });
  return { ok: true as const, tenant, owner: { id: owner.id, email: owner.email }, initialPassword };
}
