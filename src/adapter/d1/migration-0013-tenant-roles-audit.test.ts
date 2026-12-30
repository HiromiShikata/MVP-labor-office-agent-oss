import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImageBefore } from "../../migrated-database-template";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  close(): void;
};

describe("migration 0013 tenant roles and audit", () => {
  it("preserves sessions and foreign-key enforcement while rebuilding users", () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
    const database = new DatabaseSync(":memory:");
    database.deserialize(migratedDatabaseImageBefore("0013_tenant_roles_audit.sql"));
    database.exec("PRAGMA foreign_keys = ON");
    const directory = fileURLToPath(new URL("../../../migrations", import.meta.url));
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("owner-a", "tenant-a", "owner@example.com", "hash", "Owner", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
      .run("client-a", "Client A", "p", "m", "i", "e", "2026-12-27T00:00:00.000Z", "tenant-a");
    database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run("digest", "owner-a", "2026-12-27T00:00:00.000Z", "2027-01-03T00:00:00.000Z");
    database.exec(readFileSync(`${directory}/0013_tenant_roles_audit.sql`, "utf8"));
    expect(database.prepare("SELECT id,email FROM users WHERE id=?").all("owner-a")).toEqual([{ id: "owner-a", email: "owner@example.com" }]);
    expect(database.prepare("SELECT user_id FROM user_sessions WHERE token_digest=?").all("digest")).toEqual([{ user_id: "owner-a" }]);
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    expect(() =>
      database.prepare("INSERT INTO user_sessions VALUES (?,?,?,?)").run("missing", "missing-user", "2026-12-27T00:00:00.000Z", "2027-01-03T00:00:00.000Z"),
    ).toThrow();
    database.close();
  });

  it("preserves users, enforces role invariants, and cascades role assignments", () => {
    const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
    const database = new DatabaseSync(":memory:");
    database.deserialize(migratedDatabaseImageBefore("0013_tenant_roles_audit.sql"));
    const directory = fileURLToPath(new URL("../../../migrations", import.meta.url));
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("user-a", "tenant-a", "a@example.com", "hash", "Owner", "2026-12-27T00:00:00.000Z");
    database.exec(readFileSync(`${directory}/0013_tenant_roles_audit.sql`, "utf8"));
    expect(database.prepare("SELECT id FROM users").all()).toEqual([{ id: "user-a" }]);
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member", "tenant-a", "m@example.com", "hash", null, "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-a", "tenant-a", "Payroll", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("role-a", "procedure");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member", "role-a");
    database.prepare("DELETE FROM roles WHERE id=?").run("role-a");
    expect(database.prepare("SELECT COUNT(*) AS count FROM role_scopes").all()).toEqual([{ count: 0 }]);
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    database.close();
  });
});
