import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";

type Database = {
  exec(sql: string): void;
  prepare(sql: string): { get(...values: unknown[]): unknown };
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};

describe("migration 0015 tenant contract end", () => {
  it("adds a nullable contract end and preserves null for existing tenants", () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
    const database = new DatabaseSync(":memory:");
    database.deserialize(migratedDatabaseImage());
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").get("tenant-existing", "Existing Tenant", "2026-12-27T00:00:00.000Z");
    expect(database.prepare("SELECT contract_ended_at FROM tenants WHERE id=?").get("tenant-existing")).toEqual({ contract_ended_at: null });
    database.close();
  });
});
