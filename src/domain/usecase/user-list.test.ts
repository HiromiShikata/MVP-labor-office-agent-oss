import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserClientRepository } from "./adapter-interface/repository/user-client-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { listUsers } from "./user-list";

describe("listUsers", () => {
  it("returns tenant users with role and client assignments, never passwords", async () => {
    const userRepository = {
      listByTenant: async () => [{ id: "user-a", tenantId: "tenant-a", email: "a@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" }],
    } as unknown as UserRepository;
    const roleRepository = { listRoleIdsForUser: async () => ["role-a"] } as unknown as RoleRepository;
    const clientRepository = { listClientIdsForUser: async () => ["client-a"] } as unknown as UserClientRepository;
    await expect(listUsers({ userRepository, roleRepository, userClientRepository: clientRepository }, { tenantId: "tenant-a" })).resolves.toEqual([
      { id: "user-a", email: "a@example.com", fixedRole: null, roleIds: ["role-a"], clientIds: ["client-a"] },
    ]);
  });
});
