import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1UserRepository } from "./D1UserRepository";

type Database = {
  exec(sql: string): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
const createDatabase = () => {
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
          return database.prepare(sql).run(...values);
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
};

describe("D1UserRepository name persistence", () => {
  it("pins the existing user fields before the name column is implemented", async () => {
    const { database, d1 } = createDatabase();
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    const repository = new D1UserRepository(d1);
    const user = { id: "user-a", tenantId: "tenant-a", email: "staff@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" } as const;
    await repository.create(user, "stored-hash");
    await expect(repository.findByEmail(user.email)).resolves.toEqual({ user, passwordHash: "stored-hash" });
    await expect(repository.findById(user.id)).resolves.toEqual(user);
    database.close();
  });

  it("round trips the nullable name field", async () => {
    const { database, d1 } = createDatabase();
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    const repository = new D1UserRepository(d1);
    const user = { id: "user-a", tenantId: "tenant-a", name: "Staff", email: "staff@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" } as const;
    await repository.create(user, "stored-hash");
    await expect(repository.findById(user.id)).resolves.toEqual(user);
    database.close();
  });
});
