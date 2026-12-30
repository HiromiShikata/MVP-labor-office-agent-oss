import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { replaceUserRoles } from "./user-roles-replace";

describe("replaceUserRoles", () => {
  it("collapses duplicates and replaces the whole set", async () => {
    const replaced: unknown[] = [];
    const userRepository = {
      findByIdInTenant: async () => ({ id: "user-a", tenantId: "tenant-a", email: "a@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" }),
    } as unknown as UserRepository;
    const roleRepository = {
      findByIdInTenant: async (_tenant: string, id: string) => (id === "role-a" || id === "role-b" ? { id, tenantId: "tenant-a", name: id, scopes: [] } : null),
      replaceRoleIdsForUser: async (...values: unknown[]) => void replaced.push(values),
    } as unknown as RoleRepository;
    await expect(
      replaceUserRoles({ userRepository, roleRepository }, { tenantId: "tenant-a", userId: "user-a", roleIds: ["role-a", "role-a", "role-b"] }),
    ).resolves.toEqual({ ok: true, roleIds: ["role-a", "role-b"] });
    expect(replaced).toHaveLength(1);
  });

  it.each([
    ["missing-user", "user_not_found"],
    ["missing-role", "role_not_found"],
  ])("returns %s", async (kind, error) => {
    const userRepository = {
      findByIdInTenant: async () =>
        kind === "missing-user" ? null : { id: "user-a", tenantId: "tenant-a", email: "a@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" },
    } as unknown as UserRepository;
    const roleRepository = {
      findByIdInTenant: async () => (kind === "missing-role" ? null : { id: "role-a", tenantId: "tenant-a", name: "A", scopes: [] }),
      replaceRoleIdsForUser: async () => undefined,
    } as unknown as RoleRepository;
    await expect(replaceUserRoles({ userRepository, roleRepository }, { tenantId: "tenant-a", userId: "user-a", roleIds: ["role-a"] })).resolves.toEqual({
      ok: false,
      error,
    });
  });
});
