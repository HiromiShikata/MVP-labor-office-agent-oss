import { describe, expect, it } from "vitest";
import { D1TenantOwnerRepository } from "./D1TenantOwnerRepository";

describe("D1TenantOwnerRepository", () => {
  it.each([
    {
      name: "new user",
      newUser: { id: "new", passwordHash: "hash", createdAt: "created" },
      existingUserId: null,
      sql: "INSERT INTO users(id,tenant_id,name,email,password_hash,role,created_at) VALUES(?,?,?,?,?,'Owner',?)",
      values: ["new", "tenant", "Name", "owner@example.com", "hash", "created"],
    },
    {
      name: "existing user",
      newUser: null,
      existingUserId: "existing",
      sql: "UPDATE users SET role='Owner', name=? WHERE tenant_id=? AND id=?",
      values: ["Name", "tenant", "existing"],
    },
  ])("demotes before promoting a $name in one batch", async ({ newUser, existingUserId, sql, values }) => {
    type Statement = { sql: string; values: unknown[] };
    const batches: Statement[][] = [];
    const db = {
      prepare(statement: string) {
        return {
          bind(...bound: unknown[]) {
            return { sql: statement, values: bound };
          },
        };
      },
      async batch(statements: Statement[]) {
        batches.push(statements);
        return [];
      },
    } as unknown as D1Database;
    await new D1TenantOwnerRepository(db).replaceOwner({ tenantId: "tenant", ownerName: "Name", ownerEmail: "owner@example.com", existingUserId, newUser });
    expect(batches).toEqual([
      [
        { sql: "UPDATE users SET role=NULL WHERE tenant_id=? AND role='Owner'", values: ["tenant"] },
        { sql, values },
      ],
    ]);
  });
});
