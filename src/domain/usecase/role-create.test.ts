import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import { createRole } from "./role-create";

const repository = (existing: Array<{ id: string; tenantId: string; name: string; scopes: readonly never[] }> = []) =>
  ({
    listByTenant: async () => existing,
    findByIdInTenant: async () => null,
    findByNameInTenant: async (_tenantId: string, name: string) => existing.find((role) => role.name === name) ?? null,
    create: async () => undefined,
    update: async () => undefined,
    delete: async () => undefined,
    listScopesForUser: async () => [],
    listRoleIdsForUser: async () => [],
    replaceRoleIdsForUser: async () => undefined,
  }) as unknown as RoleRepository;

describe("createRole", () => {
  it("stores empty operations when operations is null", async () => {
    const created: unknown[] = [];
    const roleRepository = repository();
    roleRepository.create = async (role) => void created.push(role);
    const result = await createRole(
      roleRepository,
      { tenantId: "tenant-a", name: "Custom", scopes: ["consultation"], operations: null as never },
      () => new Date(),
      () => "role-a",
    );
    expect(result).toMatchObject({ ok: true, role: { operations: [] } });
    expect(created).toEqual([{ id: "role-a", tenantId: "tenant-a", name: "Custom", scopes: ["consultation"], operations: [] }]);
  });

  it("omits operations when the operations key is absent", async () => {
    const created: unknown[] = [];
    const roleRepository = repository();
    roleRepository.create = async (role) => void created.push(role);
    const result = await createRole(
      roleRepository,
      { tenantId: "tenant-a", name: "Custom", scopes: ["consultation"] },
      () => new Date(),
      () => "role-a",
    );
    expect(result).toEqual({ ok: true, role: { id: "role-a", tenantId: "tenant-a", name: "Custom", scopes: ["consultation"] } });
    expect(created).toEqual([{ id: "role-a", tenantId: "tenant-a", name: "Custom", scopes: ["consultation"] }]);
  });

  it.each([
    [{ name: "", scopes: ["consultation"] }, "invalid_role_name"],
    [{ name: "x".repeat(65), scopes: ["consultation"] }, "invalid_role_name"],
    [{ name: "Owner", scopes: ["consultation"] }, "reserved_role_name"],
    [{ name: "Custom", scopes: ["not-a-scope"] }, "invalid_scope"],
    [
      {
        name: "Mixed",
        scopes: ["user-and-role"],
        operations: [{ operation: "user-manage" as const, visibility: "viewable-organizations" as const }],
      },
      "scope_operation_conflict",
    ],
  ])("rejects invalid input %j with %s", async (input, error) => {
    await expect(
      createRole(
        repository(),
        { tenantId: "tenant-a", ...input },
        () => new Date(),
        () => "role-a",
      ),
    ).resolves.toEqual({ ok: false, error });
  });

  it("trims the name, persists all scopes, and creates an id", async () => {
    const created: unknown[] = [];
    const roleRepository = repository();
    roleRepository.create = async (role) => void created.push(role);
    await expect(
      createRole(
        roleRepository,
        { tenantId: "tenant-a", name: "  Payroll  ", scopes: ["procedure", "audit-log-view"] },
        () => new Date("2026-12-27T00:00:00.000Z"),
        () => "role-a",
      ),
    ).resolves.toEqual({
      ok: true,
      role: { id: "role-a", tenantId: "tenant-a", name: "Payroll", scopes: ["procedure", "audit-log-view"] },
    });
    expect(created).toHaveLength(1);
  });

  it("rejects a duplicate only within the same tenant", async () => {
    const existing = [{ id: "old", tenantId: "tenant-a", name: "Payroll", scopes: [] as const }];
    await expect(
      createRole(
        repository(existing),
        { tenantId: "tenant-a", name: "Payroll", scopes: [] },
        () => new Date(),
        () => "new",
      ),
    ).resolves.toEqual({ ok: false, error: "role_name_taken" });
    await expect(
      createRole(
        repository(existing),
        { tenantId: "tenant-b", name: "Payroll", scopes: [] },
        () => new Date(),
        () => "new",
      ),
    ).resolves.toMatchObject({ ok: true });
  });

  it("keeps a role whose operations are combined with a scope that no operation maps to", async () => {
    await expect(
      createRole(
        repository(),
        {
          tenantId: "tenant-a",
          name: "Audit viewer",
          scopes: ["audit-log-view"],
          operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
        },
        () => new Date(),
        () => "role-a",
      ),
    ).resolves.toMatchObject({ ok: true });
  });
});
