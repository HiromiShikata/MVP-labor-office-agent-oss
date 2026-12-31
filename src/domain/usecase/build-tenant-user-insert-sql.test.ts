import { describe, expect, it } from "vitest";
import { buildTenantUserInsertSql } from "./build-tenant-user-insert-sql";

const input = {
  tenantId: "tenant-a",
  tenantName: "O'Neil Office",
  email: "Owner@Example.COM",
  password: "correct horse battery",
  role: "Owner" as const,
  timestamp: "2026-12-27T00:00:00.000Z",
  userId: "user-a",
};
const passwordHasher = {
  hash: async (password: string) => `HASH:${password}`,
  verify: async (password: string, hash: string | null) => hash === `HASH:${password}`,
};

describe("buildTenantUserInsertSql", () => {
  it.each([
    [{ ...input, email: "bad" }, "invalid_email"],
    [{ ...input, password: "short" }, "password_too_short"],
    [{ ...input, password: "x".repeat(257) }, "password_too_long"],
    [{ ...input, tenantId: "", role: "Owner" as const }, "owner_requires_tenant"],
  ])("returns %s for invalid input", async (value, outcome) => {
    await expect(buildTenantUserInsertSql(value, { passwordHasher })).resolves.toEqual({ outcome });
  });

  it("builds a SuperAdmin user insert without a tenant insert", async () => {
    const result = await buildTenantUserInsertSql({ ...input, role: "SuperAdmin" }, { passwordHasher });
    expect(result.outcome).toBe("built");
    if (result.outcome === "built") expect(result.statements).toHaveLength(1);
  });

  it("writes the Owner tenant first, escapes quotes, and excludes the raw password", async () => {
    const result = await buildTenantUserInsertSql(input, { passwordHasher });
    expect(result.outcome).toBe("built");
    if (result.outcome === "built") {
      expect(result.statements).toHaveLength(2);
      expect(result.statements[0]).toContain("INSERT INTO tenants");
      expect(result.statements[0]).toContain("O''Neil Office");
      expect(result.statements[1]).toContain("INSERT INTO users");
      expect(result.statements.join(" ")).not.toContain(input.password);
      expect(await passwordHasher.verify(input.password, `HASH:${input.password}`)).toBe(true);
    }
  });
});
