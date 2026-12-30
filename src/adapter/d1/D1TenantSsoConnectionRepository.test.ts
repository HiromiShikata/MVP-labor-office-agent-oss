import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1TenantSsoConnectionRepository } from "./D1TenantSsoConnectionRepository";

type Statement = { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
type Database = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
function migrated() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
  const d1 = {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...next: unknown[]) {
          values = next;
          return statement;
        },
        async first<T>() {
          return (database.prepare(sql).get(...values) as T | undefined) ?? null;
        },
        async run() {
          database.prepare(sql).run(...values);
          return { success: true };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1TenantSsoConnectionRepository", () => {
  it("round-trips the public connection and separately stores ciphertext", async () => {
    const { database, d1 } = migrated();
    const repository = new D1TenantSsoConnectionRepository(d1);
    const connection = {
      tenantId: "tenant-a",
      provider: "microsoft" as const,
      clientId: "client-id",
      microsoftTenantId: "directory",
      allowedEmailDomain: "example.com",
      updatedAt: "2026-12-27T00:00:00.000Z",
    };
    await repository.upsert(connection, "ciphertext");
    await expect(repository.findByTenantId("tenant-a")).resolves.toEqual(connection);
    await expect(repository.findClientSecretCiphertextByTenantId("tenant-a")).resolves.toBe("ciphertext");
    database.close();
  });
});
