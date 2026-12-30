import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImageBefore } from "../../migrated-database-template";

type Statement = { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
type Database = { exec(sql: string): void; prepare(sql: string): Statement; serialize(): Uint8Array; deserialize(image: Uint8Array): void; close(): void };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
const migrations = fileURLToPath(new URL("../../../migrations", import.meta.url));
function databaseBefore0012() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImageBefore("0012_tenant_user_auth.sql"));
  return database;
}

describe("migration 0012 tenant user auth", () => {
  it("backfills legacy clients and enforces user and session constraints", () => {
    const database = databaseBefore0012();
    database.prepare("INSERT INTO clients VALUES (?,?,?,?,?,?,?)").run("legacy", "Legacy", "p", "m", "i", "e", "2026-12-27T00:00:00.000Z");
    database.exec(readFileSync(`${migrations}/0012_tenant_user_auth.sql`, "utf8"));
    expect(database.prepare("SELECT tenant_id FROM clients WHERE id=?").get("legacy")).toEqual({ tenant_id: "tenant-legacy-clients" });
    expect(database.prepare("SELECT id FROM tenants WHERE id=?").get("tenant-legacy-clients")).toEqual({ id: "tenant-legacy-clients" });
    expect(() =>
      database
        .prepare("INSERT INTO users (id, tenant_id, email, password_hash, role, created_at) VALUES (?,?,?,?,?,?)")
        .run("bad", "tenant-a", "bad@example.com", "hash", "SuperAdmin", "2026-12-27T00:00:00.000Z"),
    ).toThrow();
    expect(() =>
      database
        .prepare("INSERT INTO users (id, tenant_id, email, password_hash, role, created_at) VALUES (?,?,?,?,?,?)")
        .run("bad2", null, "bad@example.com", "hash", "Owner", "2026-12-27T00:00:00.000Z"),
    ).toThrow();
    database
      .prepare("INSERT INTO users (id, tenant_id, email, password_hash, role, created_at) VALUES (?,?,?,?,?,?)")
      .run("good", null, "good@example.com", "hash", "SuperAdmin", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO user_sessions VALUES (?,?,?,?)").run("digest", "good", "2026-12-27T00:00:00.000Z", "2027-01-03T00:00:00.000Z");
    expect(() =>
      database.prepare("INSERT INTO user_sessions VALUES (?,?,?,?)").run("digest", "good", "2026-12-27T00:00:00.000Z", "2027-01-03T00:00:00.000Z"),
    ).toThrow();
  });

  it("does not create a tenant when the legacy clients table is empty", () => {
    const database = databaseBefore0012();
    database.exec(readFileSync(`${migrations}/0012_tenant_user_auth.sql`, "utf8"));
    expect(database.prepare("SELECT id FROM tenants WHERE id=?").get("tenant-legacy-clients")).toBeUndefined();
  });
});
