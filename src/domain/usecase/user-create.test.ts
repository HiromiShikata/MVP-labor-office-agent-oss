import { describe, expect, it } from "vitest";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { createUser } from "./user-create";

const ports = (role: unknown = { id: "role-a", tenantId: "tenant-a", name: "Staff", scopes: [] }, existing: unknown = null) => ({
  userRepository: { findByEmail: async () => existing, create: async () => undefined } as unknown as UserRepository,
  roleRepository: { findByIdInTenant: async () => role } as unknown as RoleRepository,
  passwordHasher: { hash: async (password: string) => `hash:${password}`, verify: async () => true } as unknown as PasswordHasher,
  initialPasswordGenerator: { generate: () => "initial-password" },
});

describe("createUser", () => {
  it.each([
    [{ name: "", email: "staff@example.com", roleIds: [] }, "invalid_user_name"],
    [{ name: "x".repeat(65), email: "staff@example.com", roleIds: [] }, "invalid_user_name"],
    [{ name: "Staff", email: "bad", roleIds: [] }, "invalid_email"],
    [{ name: "Staff", email: "staff@example.com", roleIds: ["missing"] }, "role_not_found"],
  ] as const)("rejects invalid input with %s", async (input, error) => {
    const role = error === "role_not_found" ? null : undefined;
    await expect(createUser(ports(role), { tenantId: "tenant-a", ...input })).resolves.toEqual({ ok: false, error });
  });

  it("creates a tenant user with normalized name and a hashed generated password", async () => {
    const created: unknown[] = [];
    const repository = ports();
    repository.userRepository.create = async (user, passwordHash) => void created.push({ user, passwordHash });
    const assigned: unknown[] = [];
    repository.roleRepository.replaceRoleIdsForUser = async (...args: unknown[]) => void assigned.push(args);
    await expect(createUser(repository, { tenantId: "tenant-a", name: "  Staff  ", email: "staff@example.com", roleIds: ["role-a"] })).resolves.toEqual({
      ok: true,
      user: { id: expect.any(String), tenantId: "tenant-a", name: "Staff", email: "staff@example.com", fixedRole: null, roleIds: ["role-a"] },
      initialPassword: "initial-password",
    });
    expect(created[0]).toMatchObject({ passwordHash: "hash:initial-password" });
    expect(assigned).toEqual([["tenant-a", expect.any(String), ["role-a"]]]);
  });
});
