import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1TenantSsoLoginAttemptRepository } from "./D1TenantSsoLoginAttemptRepository";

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

describe("D1TenantSsoLoginAttemptRepository", () => {
  it("round-trips and atomically consumes an attempt only once", async () => {
    const { database, d1 } = migrated();
    const repository = new D1TenantSsoLoginAttemptRepository(d1);
    const attempt = {
      stateDigest: "digest",
      tenantId: "tenant-a",
      nonce: "nonce",
      codeVerifier: "verifier",
      createdAt: "2026-12-27T00:00:00.000Z",
      expiresAt: "2026-12-27T00:10:00.000Z",
    };
    await repository.create(attempt);
    await expect(repository.consume("digest")).resolves.toEqual(attempt);
    await expect(repository.consume("digest")).resolves.toBeNull();
    database.close();
  });
});
