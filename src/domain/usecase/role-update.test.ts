import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import { updateRole } from "./role-update";

const role = { id: "role-a", tenantId: "tenant-a", name: "Old", scopes: ["consultation"] as const };
const makeRepository = (found: typeof role | null = role) => {
  const updated: unknown[] = [];
  const repository = {
    listByTenant: async () => [role],
    findByIdInTenant: async () => found,
    findByNameInTenant: async () => null,
    create: async () => undefined,
    update: async (value: unknown) => void updated.push(value),
    delete: async () => undefined,
    listScopesForUser: async () => [],
    listRoleIdsForUser: async () => [],
    replaceRoleIdsForUser: async () => undefined,
  } as unknown as RoleRepository;
  return { repository, updated };
};

describe("updateRole", () => {
  it.each([
    ["null", { operations: null }],
    ["absent", {}],
  ])("preserves current operations when operations is %s", async (_caseName, operations) => {
    const currentOperations = [{ operation: "user-manage", visibility: "viewable-organizations" }] as const;
    const currentRole = { ...role, scopes: [] as const, operations: currentOperations };
    const updated: unknown[] = [];
    const repository = {
      listByTenant: async () => [currentRole],
      findByIdInTenant: async () => currentRole,
      findByNameInTenant: async () => null,
      create: async () => undefined,
      update: async (value: unknown) => void updated.push(value),
      delete: async () => undefined,
      listScopesForUser: async () => [],
      listRoleIdsForUser: async () => [],
      replaceRoleIdsForUser: async () => undefined,
    } as unknown as RoleRepository;
    const result = await updateRole(repository, { tenantId: "tenant-a", roleId: "role-a", name: "Renamed", scopes: [], ...operations }, () => new Date());
    expect(result).toEqual({ ok: true, role: { ...currentRole, name: "Renamed", scopes: [] } });
    expect(updated).toEqual([{ ...currentRole, name: "Renamed", scopes: [] }]);
  });

  it.each([
    ["missing", "role_not_found"],
    ["Owner", "reserved_role_name"],
  ])("returns %s errors", async (name, error) => {
    const { repository } = makeRepository(name === "missing" ? null : role);
    await expect(updateRole(repository, { tenantId: "tenant-a", roleId: "role-a", name, scopes: ["procedure"] }, () => new Date())).resolves.toEqual({
      ok: false,
      error,
    });
  });

  it("replaces the role name and scopes as a whole", async () => {
    const { repository, updated } = makeRepository();
    await expect(
      updateRole(repository, { tenantId: "tenant-a", roleId: "role-a", name: "New", scopes: ["procedure", "audit-log-view"] }, () => new Date()),
    ).resolves.toMatchObject({ ok: true, role: { name: "New", scopes: ["procedure", "audit-log-view"] } });
    expect(updated).toHaveLength(1);
  });
});
