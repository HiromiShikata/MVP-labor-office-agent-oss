import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1TenantRepository } from "./D1TenantRepository";

type Database = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
const migratedDatabase = () => {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  const db = {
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
        async all<T>() {
          return { results: database.prepare(sql).all(...values) as T[] };
        },
        async run() {
          return database.prepare(sql).run(...values);
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, db };
};

describe("D1TenantRepository", () => {
  it("lists tenant summaries and creates a tenant with its Owner account", async () => {
    const { database, db } = migratedDatabase();
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("owner-a", "tenant-a", "owner@example.com", "hash", "Owner", "2026-12-27T00:00:00.000Z");
    const repository = new D1TenantRepository(db);
    await expect(repository.listTenantSummaries()).resolves.toEqual([
      { id: "tenant-a", name: "Tenant A", ownerName: null, ownerEmail: "owner@example.com", createdAt: "2026-12-27T00:00:00.000Z" },
    ]);
    database.close();
  });
});
