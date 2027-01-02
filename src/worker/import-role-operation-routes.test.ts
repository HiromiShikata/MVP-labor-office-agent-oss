import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};
type D1LikeDatabase = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
type ImportBody = { rows?: Array<{ line: number; status: string; errors: string[] }>; importedCount?: number; error?: string };

const env = (db: D1LikeDatabase) => ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" }) as never;
const now = "2026-12-27T00:00:00.000Z";
const csvOf = (header: string, ...rows: string[]) => [header, ...rows].join("\n");
const userCsv = (...rows: string[]) => csvOf("name,email,role,organization", ...rows);
const clientCsv = (...rows: string[]) => csvOf("name,prefecture,municipality,industry,employee_band", ...rows);
const organizationCsv = (...rows: string[]) => csvOf("kind,name", ...rows);

const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", now);
  const insertUser = database.prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)");
  insertUser.run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now);
  insertUser.run("viewable-users", "tenant-a", "viewable-users@example.com", passwordHash, null, now);
  insertUser.run("tenant-users", "tenant-a", "tenant-users@example.com", passwordHash, null, now);
  insertUser.run("tenant-clients", "tenant-a", "tenant-clients@example.com", passwordHash, null, now);
  insertUser.run("viewable-clients", "tenant-a", "viewable-clients@example.com", passwordHash, null, now);
  insertUser.run("viewable-orgs", "tenant-a", "viewable-orgs@example.com", passwordHash, null, now);
  insertUser.run("tenant-orgs", "tenant-a", "tenant-orgs@example.com", passwordHash, null, now);
  const insertRole = database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)");
  insertRole.run("viewable-users-role", "tenant-a", "Viewable users", now);
  insertRole.run("tenant-users-role", "tenant-a", "Tenant users", now);
  insertRole.run("tenant-clients-role", "tenant-a", "Tenant clients", now);
  insertRole.run("viewable-clients-role", "tenant-a", "Viewable clients", now);
  insertRole.run("viewable-orgs-role", "tenant-a", "Viewable orgs", now);
  insertRole.run("tenant-orgs-role", "tenant-a", "Tenant orgs", now);
  insertRole.run("consultation-role", "tenant-a", "Consultation", now);
  insertRole.run("plain-role", "tenant-a", "Plain", now);
  const insertOperation = database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)");
  insertOperation.run("viewable-users-role", "user-manage", "viewable-organizations");
  insertOperation.run("tenant-users-role", "user-manage", "tenant");
  insertOperation.run("tenant-clients-role", "client-and-employee-register", "tenant");
  insertOperation.run("viewable-clients-role", "client-and-employee-register", "viewable-organizations");
  insertOperation.run("viewable-orgs-role", "organization-manage", "viewable-organizations");
  insertOperation.run("tenant-orgs-role", "organization-manage", "tenant");
  insertOperation.run("consultation-role", "consultation-view", "tenant");
  const insertUserRole = database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)");
  insertUserRole.run("viewable-users", "viewable-users-role");
  insertUserRole.run("tenant-users", "tenant-users-role");
  insertUserRole.run("tenant-clients", "tenant-clients-role");
  insertUserRole.run("viewable-clients", "viewable-clients-role");
  insertUserRole.run("viewable-orgs", "viewable-orgs-role");
  insertUserRole.run("tenant-orgs", "tenant-orgs-role");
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
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      for (const statement of statements) await statement.run();
      return [];
    },
  } as D1LikeDatabase;
  return { db, database };
};

const login = async (db: D1LikeDatabase, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    env(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const post = (db: D1LikeDatabase, cookie: string, path: string, body: unknown) =>
  app.request(path, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) }, env(db));
const count = (database: SqliteDatabase, sql: string, ...values: unknown[]) => (database.prepare(sql).get(...values) as { n: number }).n;

describe("role operation checks on the import APIs", { timeout: 120000 }, () => {
  it("refuses a user import from a caller whose user-manage operation is viewable-organizations only", async () => {
    const { db, database } = await seed();
    const response = await post(db, await login(db, "viewable-users@example.com"), "/api/users/import", {
      csv: userCsv("Taro,taro@example.com,Plain,"),
      confirm: true,
    });
    expect(response.status).toBe(403);
    expect(count(database, "SELECT COUNT(*) AS n FROM users WHERE email=?", "taro@example.com")).toBe(0);
  });

  it("refuses a user import that assigns a role whose operation the caller does not hold", async () => {
    const { db, database } = await seed();
    const response = await post(db, await login(db, "tenant-users@example.com"), "/api/users/import", {
      csv: userCsv("Hanako,hanako@example.com,Consultation,"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    expect(((await response.json()) as ImportBody).rows?.[0]?.errors).toEqual(["role_operation_not_granted"]);
    expect(count(database, "SELECT COUNT(*) AS n FROM users WHERE email=?", "hanako@example.com")).toBe(0);
  });

  it("accepts a client import from a caller whose role holds client-and-employee-register without a legacy client scope", async () => {
    const { db, database } = await seed();
    const before = count(database, "SELECT COUNT(*) AS n FROM clients WHERE tenant_id=?", "tenant-a");
    const response = await post(db, await login(db, "tenant-clients@example.com"), "/api/clients/import", {
      csv: clientCsv("New Client,Osaka,Osaka,Technology,10-49"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(count(database, "SELECT COUNT(*) AS n FROM clients WHERE tenant_id=?", "tenant-a")).toBe(before + 1);
  });

  it("accepts a client import from a caller whose client-and-employee-register operation is viewable-organizations only", async () => {
    const { db, database } = await seed();
    const before = count(database, "SELECT COUNT(*) AS n FROM clients WHERE tenant_id=?", "tenant-a");
    const response = await post(db, await login(db, "viewable-clients@example.com"), "/api/clients/import", {
      csv: clientCsv("New Client,Osaka,Osaka,Technology,10-49"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(count(database, "SELECT COUNT(*) AS n FROM clients WHERE tenant_id=?", "tenant-a")).toBe(before + 1);
  });

  it("refuses an organization import from a caller whose organization-manage operation is viewable-organizations only", async () => {
    const { db, database } = await seed();
    const response = await post(db, await login(db, "viewable-orgs@example.com"), "/api/organizations/import", {
      csv: organizationCsv("department,Sales"),
      confirm: true,
    });
    expect(response.status).toBe(403);
    expect(count(database, "SELECT COUNT(*) AS n FROM organizations WHERE name=?", "Sales")).toBe(0);
  });

  it("accepts an organization import from a caller whose organization-manage operation is tenant-wide", async () => {
    const { db, database } = await seed();
    const response = await post(db, await login(db, "tenant-orgs@example.com"), "/api/organizations/import", {
      csv: organizationCsv("department,Sales"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(count(database, "SELECT COUNT(*) AS n FROM organizations WHERE name=?", "Sales")).toBe(1);
  });
});
