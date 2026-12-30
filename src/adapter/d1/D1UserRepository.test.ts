import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1UserRepository } from "./D1UserRepository";

type Statement = { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
type Database = {
  exec(sql: string): void;
  prepare(sql: string): Statement;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
function createMigratedD1() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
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

describe("D1UserRepository", () => {
  it("creates and finds a user by normalized email and id", async () => {
    const { database, d1 } = createMigratedD1();
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "A", "2026-12-27T00:00:00.000Z");
    const repository = new D1UserRepository(d1);
    const user = { id: "user-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner" as const, createdAt: "2026-12-27T00:00:00.000Z" };
    await repository.create(user, "stored-hash");
    await expect(repository.findByEmail("owner@example.com")).resolves.toEqual({ user, passwordHash: "stored-hash" });
    await expect(repository.findById(user.id)).resolves.toEqual(user);
    database.close();
  });
});
