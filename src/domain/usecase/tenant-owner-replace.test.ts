import { describe, expect, it, vi } from "vitest";
import type { User } from "../user/user";
import { replaceTenantOwner } from "./tenant-owner-replace";

const actor: User = { id: "admin", tenantId: null, email: "admin@example.com", role: "SuperAdmin", createdAt: "date" };
const tenant = { id: "tenant", name: "Tenant", ownerEmail: "old@example.com", createdAt: "date" };
const user: User = { id: "existing", tenantId: "tenant", email: "owner@example.com", role: null, createdAt: "date" };

function setup() {
  const findTenantSummaryById = vi.fn(async (_id: string) => tenant as typeof tenant | null);
  const findByEmail = vi.fn(async (_email: string) => null as { user: User; passwordHash: string } | null);
  const listSummariesByTenant = vi.fn(
    async (_id: string) =>
      [] as {
        id: string;
        tenantId: string;
        kind: "client" | "department";
        name: string;
        clientId: string | null;
        memberUserIds: string[];
        viewerUserIds: string[];
        createdAt: string;
        updatedAt: string;
      }[],
  );
  const replaceOwner = vi.fn(async (_input: unknown) => {});
  const create = vi.fn(async (_event: unknown) => {});
  const hash = vi.fn(async (_password: string) => "hashed-password");
  const generate = vi.fn(() => "initial-password");
  const ports = {
    tenantRepository: { findTenantSummaryById },
    userRepository: { findByEmail },
    organizationRepository: { listSummariesByTenant },
    tenantOwnerRepository: { replaceOwner },
    auditEventRepository: { create },
    passwordHasher: { hash },
    initialPasswordGenerator: { generate },
  } as unknown as Parameters<typeof replaceTenantOwner>[0];
  const input = { actor, tenantId: "tenant", ownerName: "  Owner Name  ", ownerEmail: " OWNER@EXAMPLE.COM " };
  const ids = ["new-user", "audit-id"];
  const run = () => replaceTenantOwner(ports, input, "timestamp", () => ids.shift() ?? "audit-id");
  return { findTenantSummaryById, findByEmail, listSummariesByTenant, replaceOwner, create, hash, generate, input, run };
}

describe("replaceTenantOwner", () => {
  it.each(["Owner", null] as const)("rejects role %s", async (role) => {
    const f = setup();
    f.input.actor = { ...actor, role };
    expect(await f.run()).toEqual({ ok: false, error: "forbidden" });
    expect(f.findTenantSummaryById).not.toHaveBeenCalled();
  });
  it("rejects an unknown tenant", async () => {
    const f = setup();
    f.findTenantSummaryById.mockResolvedValue(null);
    expect(await f.run()).toEqual({ ok: false, error: "tenant_not_found" });
    expect(f.findTenantSummaryById).toHaveBeenCalledWith("tenant");
    expect(f.findByEmail).not.toHaveBeenCalled();
  });
  it.each(["", "   ", "x".repeat(65)])("rejects invalid owner name %s", async (name) => {
    const f = setup();
    f.input.ownerName = name;
    expect(await f.run()).toEqual({ ok: false, error: "invalid_owner_name" });
    expect(f.replaceOwner).not.toHaveBeenCalled();
  });
  it("rejects an invalid email", async () => {
    const f = setup();
    f.input.ownerEmail = "invalid";
    expect(await f.run()).toEqual({ ok: false, error: "invalid_owner_email" });
    expect(f.findByEmail).not.toHaveBeenCalled();
  });
  it("rejects an email belonging to another tenant", async () => {
    const f = setup();
    f.findByEmail.mockResolvedValue({ user: { ...user, tenantId: "other" }, passwordHash: "hash" });
    expect(await f.run()).toEqual({ ok: false, error: "owner_email_taken" });
    expect(f.replaceOwner).not.toHaveBeenCalled();
  });
  it("rejects a client organization member", async () => {
    const f = setup();
    f.findByEmail.mockResolvedValue({ user, passwordHash: "hash" });
    f.listSummariesByTenant.mockResolvedValue([
      {
        id: "org",
        tenantId: "tenant",
        kind: "client",
        name: "Client",
        clientId: "client",
        memberUserIds: ["existing"],
        viewerUserIds: [],
        createdAt: "date",
        updatedAt: "date",
      },
    ]);
    expect(await f.run()).toEqual({ ok: false, error: "owner_is_client_contact" });
    expect(f.listSummariesByTenant).toHaveBeenCalledWith("tenant");
    expect(f.replaceOwner).not.toHaveBeenCalled();
  });
  it("creates an owner with a hashed password and an audit event", async () => {
    const f = setup();
    expect(await f.run()).toEqual({
      ok: true,
      tenant: { ...tenant, ownerName: "Owner Name", ownerEmail: "owner@example.com" },
      initialPassword: "initial-password",
    });
    expect(f.findByEmail).toHaveBeenCalledWith("owner@example.com");
    expect(f.hash).toHaveBeenCalledWith("initial-password");
    expect(f.replaceOwner).toHaveBeenCalledWith({
      tenantId: "tenant",
      ownerName: "Owner Name",
      ownerEmail: "owner@example.com",
      existingUserId: null,
      newUser: { id: "new-user", passwordHash: "hashed-password", createdAt: "timestamp" },
    });
    expect(f.create).toHaveBeenCalledWith({
      id: "audit-id",
      tenantId: "tenant",
      actorUserId: "admin",
      action: "PUT /api/tenants/:id/owner",
      targetPath: "/api/tenants/tenant/owner",
      status: 200,
      occurredAt: "timestamp",
    });
  });
  it("promotes a same-tenant user without generating a password", async () => {
    const f = setup();
    f.findByEmail.mockResolvedValue({ user, passwordHash: "hash" });
    expect(await f.run()).toEqual({ ok: true, tenant: { ...tenant, ownerName: "Owner Name", ownerEmail: "owner@example.com" }, initialPassword: null });
    expect(f.replaceOwner).toHaveBeenCalledWith({
      tenantId: "tenant",
      ownerName: "Owner Name",
      ownerEmail: "owner@example.com",
      existingUserId: "existing",
      newUser: null,
    });
    expect(f.generate).not.toHaveBeenCalled();
    expect(f.hash).not.toHaveBeenCalled();
    expect(f.create).toHaveBeenCalledWith({
      id: "new-user",
      tenantId: "tenant",
      actorUserId: "admin",
      action: "PUT /api/tenants/:id/owner",
      targetPath: "/api/tenants/tenant/owner",
      status: 200,
      occurredAt: "timestamp",
    });
  });
});
