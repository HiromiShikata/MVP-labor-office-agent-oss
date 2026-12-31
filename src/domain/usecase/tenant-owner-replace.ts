import { parseEmailAddress } from "../user/email-address";
import type { User } from "../user/user";
import type { InitialPasswordGenerator } from "./adapter-interface/initial-password-generator";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { OrganizationRepository } from "./adapter-interface/repository/organization-repository";
import type { TenantOwnerRepository } from "./adapter-interface/repository/tenant-owner-repository";
import type { TenantRepository } from "./adapter-interface/repository/tenant-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";

export async function replaceTenantOwner(
  ports: {
    tenantRepository: TenantRepository;
    tenantOwnerRepository: TenantOwnerRepository;
    userRepository: UserRepository;
    organizationRepository: OrganizationRepository;
    passwordHasher: PasswordHasher;
    initialPasswordGenerator: InitialPasswordGenerator;
    auditEventRepository: AuditEventRepository;
  },
  input: { actor: User; tenantId: string; ownerName: string; ownerEmail: string },
  replacedAt: string,
  newId: () => string,
) {
  if (input.actor.role !== "SuperAdmin") return { ok: false as const, error: "forbidden" as const };
  const tenant = await ports.tenantRepository.findTenantSummaryById(input.tenantId);
  if (!tenant) return { ok: false as const, error: "tenant_not_found" as const };
  const ownerName = input.ownerName.trim();
  if (!ownerName || ownerName.length > 64) return { ok: false as const, error: "invalid_owner_name" as const };
  const parsed = parseEmailAddress(input.ownerEmail);
  if (parsed.outcome === "invalid") return { ok: false as const, error: "invalid_owner_email" as const };
  const existing = (await ports.userRepository.findByEmail(parsed.email))?.user ?? null;
  if (existing && existing.tenantId !== tenant.id) return { ok: false as const, error: "owner_email_taken" as const };
  if (existing) {
    const organizations = await ports.organizationRepository.listSummariesByTenant(tenant.id);
    if (organizations.some((organization) => organization.kind === "client" && organization.memberUserIds.includes(existing.id)))
      return { ok: false as const, error: "owner_is_client_contact" as const };
  }
  const initialPassword = existing ? null : ports.initialPasswordGenerator.generate();
  await ports.tenantOwnerRepository.replaceOwner({
    tenantId: tenant.id,
    ownerName,
    ownerEmail: parsed.email,
    existingUserId: existing?.id ?? null,
    newUser: initialPassword === null ? null : { id: newId(), passwordHash: await ports.passwordHasher.hash(initialPassword), createdAt: replacedAt },
  });
  await ports.auditEventRepository.create({
    id: newId(),
    tenantId: tenant.id,
    actorUserId: input.actor.id,
    action: "PUT /api/tenants/:id/owner",
    targetPath: `/api/tenants/${tenant.id}/owner`,
    status: 200,
    occurredAt: replacedAt,
  });
  return { ok: true as const, tenant: { ...tenant, ownerName, ownerEmail: parsed.email }, initialPassword };
}
