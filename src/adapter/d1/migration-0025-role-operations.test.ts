import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

type Statement = { all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
type Database = { exec(sql: string): void; prepare(sql: string): Statement; close(): void };
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Database };
const migrations = fileURLToPath(new URL("../../../migrations", import.meta.url));

describe("role operations migration", () => {
  it("keeps legacy scopes and creates an empty constrained operation table", () => {
    const database = new DatabaseSync(":memory:");
    for (const name of ["0001_init.sql", "0012_tenant_user_auth.sql", "0013_tenant_roles_audit.sql"])
      database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-a", "tenant-a", "Payroll", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("role-a", "procedure");

    database.exec(readFileSync(`${migrations}/0025_role_operations.sql`, "utf8"));

    expect(database.prepare("SELECT role_id,scope FROM role_scopes").all()).toEqual([{ role_id: "role-a", scope: "procedure" }]);
    expect(database.prepare("SELECT role_id,operation,visibility FROM role_operations").all()).toEqual([]);
    expect(() =>
      database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run("role-a", "unknown-operation", "tenant"),
    ).toThrow();
    expect(() =>
      database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run("role-a", "consultation-view", "unknown-visibility"),
    ).toThrow();
    database.close();
  });
});
