import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1ClientRepository } from "./D1ClientRepository";

type Statement = { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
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
  const d1 = {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...next: unknown[]) {
          values = next;
          return statement;
        },
        async all<T>() {
          return { results: database.prepare(sql).all(...values) as T[] };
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

describe("D1ClientRepository", () => {
  it("returns tenant ids and null for unscoped or unknown clients", async () => {
    const { database, d1 } = migrated();
    database.exec(
      "INSERT INTO tenants(id,name,created_at) VALUES ('tenant-a','A','2026-12-27T00:00:00.000Z'); INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES ('client-a','A','p','m','i','e','2026-12-27T00:00:00.000Z','tenant-a'),('client-none','N','p','m','i','e','2026-12-27T00:00:00.000Z',NULL);",
    );
    const repository = new D1ClientRepository(d1);
    await expect(repository.findTenantIdByClientId("client-a")).resolves.toBe("tenant-a");
    await expect(repository.findTenantIdByClientId("client-none")).resolves.toBeNull();
    await expect(repository.findTenantIdByClientId("unknown")).resolves.toBeNull();
    database.close();
  });
});
