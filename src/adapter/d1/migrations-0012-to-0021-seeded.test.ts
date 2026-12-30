import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Statement = { all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
type Database = { exec(sql: string): void; prepare(sql: string): Statement; close(): void };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
const migrations = fileURLToPath(new URL("../../../migrations", import.meta.url));

function databaseThrough(number: number) {
  const database = new DatabaseSync(":memory:");
  for (const name of [
    "0001_init.sql",
    "0003_laws.sql",
    "0004_routing.sql",
    "0005_employee_events.sql",
    "0006_consents.sql",
    "0007_grant_courses.sql",
    "0008_review_requested.sql",
    "0009_evidence_fts_trigram.sql",
    "0010_labor_standards_act_supplementary_article_136.sql",
    "0011_ai_usage_anthropic_micro_usd.sql",
  ].filter((name) => Number(name.slice(0, 4)) <= number))
    database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
  return database;
}

describe("seeded migrations 0012 to 0021", () => {
  it("preserves representative rows and foreign keys", () => {
    const database = databaseThrough(11);
    const timestamp = "2026-12-27T00:00:00.000Z";
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
      .run("client-a", "Client A", "p", "m", "i", "e", timestamp);

    const pending = readdirSync(migrations)
      .filter((name) => name.endsWith(".sql") && Number(name.slice(0, 4)) >= 12 && Number(name.slice(0, 4)) <= 21)
      .sort();
    database.exec(readFileSync(`${migrations}/0012_tenant_user_auth.sql`, "utf8"));
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("owner-a", "tenant-legacy-clients", "owner@example.com", "hash", "Owner", timestamp);
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("admin-a", null, "admin@example.com", "hash", "SuperAdmin", timestamp);
    database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run("digest-owner", "owner-a", timestamp, "2027-01-03T00:00:00.000Z");
    database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run("digest-admin", "admin-a", timestamp, "2027-01-03T00:00:00.000Z");

    database.exec(readFileSync(`${migrations}/0013_tenant_roles_audit.sql`, "utf8"));

    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-a", "tenant-legacy-clients", "Payroll", timestamp);
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("role-a", "procedure");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("owner-a", "role-a");

    for (const name of pending.filter((entry) => Number(entry.slice(0, 4)) >= 14 && Number(entry.slice(0, 4)) < 21))
      database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
    database.exec(readFileSync(`${migrations}/0021_organizations.sql`, "utf8"));

    const count = (table: string) => database.prepare(`SELECT COUNT(*) AS count FROM ${table}`).all();
    expect(count("clients")).toEqual([{ count: 1 }]);
    expect(count("tenants")).toEqual([{ count: 1 }]);
    expect(count("users")).toEqual([{ count: 2 }]);
    expect(count("user_sessions")).toEqual([{ count: 2 }]);
    expect(count("roles")).toEqual([{ count: 1 }]);
    expect(count("role_scopes")).toEqual([{ count: 1 }]);
    expect(count("user_roles")).toEqual([{ count: 1 }]);
    expect(database.prepare("SELECT email,tenant_id FROM users ORDER BY id").all()).toEqual([
      { email: "admin@example.com", tenant_id: null },
      { email: "owner@example.com", tenant_id: "tenant-legacy-clients" },
    ]);
    expect(database.prepare("SELECT token_digest,user_id FROM user_sessions ORDER BY token_digest").all()).toEqual([
      { token_digest: "digest-admin", user_id: "admin-a" },
      { token_digest: "digest-owner", user_id: "owner-a" },
    ]);
    expect(database.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
    for (const table of ["user_sessions", "users", "role_scopes"])
      expect(database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name=?").all(table)).toEqual([{ name: table }]);
    database.close();
  }, 30_000);
});
