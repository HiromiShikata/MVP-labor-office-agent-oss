import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import { listRoles } from "./role-list";

describe("listRoles", () => {
  it("lists only the requested tenant", async () => {
    const roles = [{ id: "role-a", tenantId: "tenant-a", name: "Payroll", scopes: ["procedure"] as const }];
    const repository = { listByTenant: async (tenantId: string) => (tenantId === "tenant-a" ? roles : []) } as unknown as RoleRepository;
    await expect(listRoles(repository, { tenantId: "tenant-a" })).resolves.toEqual(roles);
  });
});
