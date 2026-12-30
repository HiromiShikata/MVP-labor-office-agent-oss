import { describe, expect, it } from "vitest";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import { deleteRole } from "./role-delete";

describe("deleteRole", () => {
  it("is idempotent for an absent role", async () => {
    const deleted: unknown[] = [];
    const repository = { delete: async (...values: unknown[]) => void deleted.push(values) } as unknown as RoleRepository;
    await expect(deleteRole(repository, { tenantId: "tenant-a", roleId: "missing" })).resolves.toEqual({ ok: true });
    await expect(deleteRole(repository, { tenantId: "tenant-a", roleId: "missing" })).resolves.toEqual({ ok: true });
    expect(deleted).toHaveLength(2);
  });
});
