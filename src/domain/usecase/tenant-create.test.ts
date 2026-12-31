import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { AuditEventRepository } from "./adapter-interface/repository/audit-event-repository";
import type { TenantRepository } from "./adapter-interface/repository/tenant-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { createTenant } from "./tenant-create";

const actor: User = { id: "admin", tenantId: null, email: "admin@example.com", role: "SuperAdmin", createdAt: "2026-12-27T00:00:00.000Z" };
const owner: User = { id: "owner", tenantId: "tenant-new", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" };
const newIds = (ids: readonly string[]) => {
  let index = 0;
  return () => ids[index++] ?? "unexpected-id";
};
const ports = (existing: { user: User; passwordHash: string } | null = null) => ({
  tenantRepository: { createTenantWithOwner: async () => undefined } as unknown as TenantRepository,
  userRepository: { findByEmail: async () => existing } as unknown as UserRepository,
  passwordHasher: { hash: async (password: string) => `hash:${password}` } as unknown as PasswordHasher,
  initialPasswordGenerator: { generate: () => "initial-password" },
  auditEventRepository: { create: async () => undefined } as unknown as AuditEventRepository,
});

describe("createTenant", () => {
  it.each([
    [{ ...actor, role: "Owner" as const }, "Tenant A", "owner@example.com", "forbidden"],
    [actor, "", "owner@example.com", "invalid_tenant_name"],
    [actor, "x".repeat(65), "owner@example.com", "invalid_tenant_name"],
    [actor, "Tenant A", "not-an-email", "invalid_owner_email"],
  ] as const)("rejects invalid request with %s", async (requestActor, name, ownerEmail, error) => {
    await expect(
      createTenant(ports(), { actor: requestActor, name, ownerEmail }, "2026-12-27T00:00:00.000Z", newIds(["tenant-new", "owner"])),
    ).resolves.toEqual({
      ok: false,
      error,
    });
  });

  it("creates an Owner, hashes and returns the initial password once, and records the new tenant audit event", async () => {
    const created: unknown[] = [];
    const audited: unknown[] = [];
    const repository = ports();
    repository.tenantRepository.createTenantWithOwner = async (value) => void created.push(value);
    repository.auditEventRepository.create = async (value) => void audited.push(value);
    await expect(
      createTenant(repository, { actor, name: "  Tenant A  ", ownerEmail: "owner@example.com" }, "2026-12-27T00:00:00.000Z", newIds(["tenant-new", "owner"])),
    ).resolves.toEqual({
      ok: true,
      tenant: { id: "tenant-new", name: "Tenant A", createdAt: "2026-12-27T00:00:00.000Z" },
      owner: { id: "owner", email: "owner@example.com" },
      initialPassword: "initial-password",
    });
    expect(created[0]).toMatchObject({ tenant: { id: "tenant-new" }, owner, ownerPasswordHash: "hash:initial-password" });
    expect(audited[0]).toMatchObject({ tenantId: "tenant-new", actorUserId: "admin", action: "POST /api/tenants", targetPath: "/api/tenants", status: 201 });
  });
});
