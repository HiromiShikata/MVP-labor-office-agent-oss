import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { TenantRepository, TenantSummary } from "./adapter-interface/repository/tenant-repository";
import { listTenants } from "./tenant-list";

const superAdmin: User = { id: "admin", tenantId: null, email: "admin@example.com", role: "SuperAdmin", createdAt: "2026-12-27T00:00:00.000Z" };
const owner: User = { id: "owner", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" };
const tenants: TenantSummary[] = [
  { id: "tenant-a", name: "Tenant A", ownerName: "Owner", ownerEmail: "owner@example.com", createdAt: "2026-12-27T00:00:00.000Z" },
];

describe("listTenants", () => {
  it.each([
    [superAdmin, { ok: true, tenants }],
    [owner, { ok: false, error: "forbidden" }],
  ] as const)("returns the expected result for %s", async (actor, expected) => {
    const tenantRepository = { listTenantSummaries: async () => tenants } as unknown as TenantRepository;
    await expect(listTenants({ tenantRepository }, { actor })).resolves.toEqual(expected);
  });
});
