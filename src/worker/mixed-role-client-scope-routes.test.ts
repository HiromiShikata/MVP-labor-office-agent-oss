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

const env = (db: D1LikeDatabase) =>
  ({
    DB: db,
    TENANT_AUTH_ENABLED: "true",
    TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
    TWO_FACTOR_ISSUER: "Labor Office",
    LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
    LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
    LOGIN_THROTTLE_WINDOW_SECONDS: "60",
    LOGIN_THROTTLE_LOCK_SECONDS: "300",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
  }) as never;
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
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "Chiba", "Katsuura", "Service", "1-9", now, "tenant-a");
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
    .run("client-b", "Client B", "Tokyo", "Chiyoda", "Retail", "1-9", now, "tenant-a");
  database
    .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
    .run("consultation-a", "client-a", "Subject", "open", now, now, null, null);
  const insertUser = database.prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)");
  insertUser.run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now);
  insertUser.run("viewable-users", "tenant-a", "viewable-users@example.com", passwordHash, null, now);
  insertUser.run("tenant-users", "tenant-a", "tenant-users@example.com", passwordHash, null, now);
  insertUser.run("viewable-clients", "tenant-a", "viewable-clients@example.com", passwordHash, null, now);
  insertUser.run("viewable-orgs", "tenant-a", "viewable-orgs@example.com", passwordHash, null, now);
  insertUser.run("mixed-user", "tenant-a", "mixed-user@example.com", passwordHash, null, now);
  insertUser.run("tenant-orgs", "tenant-a", "tenant-orgs@example.com", passwordHash, null, now);
  const insertRole = database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)");
  insertRole.run("viewable-users-role", "tenant-a", "Viewable users", now);
  insertRole.run("tenant-users-role", "tenant-a", "Tenant users", now);
  insertRole.run("viewable-clients-role", "tenant-a", "Viewable clients", now);
  insertRole.run("viewable-orgs-role", "tenant-a", "Viewable orgs", now);
  insertRole.run("tenant-orgs-role", "tenant-a", "Tenant orgs", now);
  insertRole.run("consultation-role", "tenant-a", "Consultation", now);
  insertRole.run("plain-role", "tenant-a", "Plain", now);
  insertRole.run("legacy-consultation-role", "tenant-a", "Legacy consultation", now);
  insertRole.run("viewable-consultation-role", "tenant-a", "Viewable consultation", now);
  const insertOperation = database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)");
  insertOperation.run("viewable-users-role", "user-manage", "viewable-organizations");
  insertOperation.run("tenant-users-role", "user-manage", "tenant");
  insertOperation.run("viewable-clients-role", "client-and-employee-register", "viewable-organizations");
  insertOperation.run("viewable-orgs-role", "organization-manage", "viewable-organizations");
  insertOperation.run("tenant-orgs-role", "organization-manage", "tenant");
  insertOperation.run("consultation-role", "consultation-view", "tenant");
  insertOperation.run("viewable-consultation-role", "consultation-view", "viewable-organizations");
  const insertUserRole = database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)");
  insertUserRole.run("viewable-users", "viewable-users-role");
  insertUserRole.run("tenant-users", "tenant-users-role");
  insertUserRole.run("viewable-clients", "viewable-clients-role");
  insertUserRole.run("viewable-orgs", "viewable-orgs-role");
  insertUserRole.run("tenant-orgs", "tenant-orgs-role");
  insertUserRole.run("mixed-user", "legacy-consultation-role");
  insertUserRole.run("mixed-user", "viewable-consultation-role");
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("legacy-consultation-role", "consultation");
  database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("mixed-user", "client-a");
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

describe("a user holding a legacy scope and a viewable operation grant", { timeout: 120000 }, () => {
  it("keeps the clients assigned to the user through the legacy scope", async () => {
    const { db } = await seed();
    const response = await app.request("/api/consultations?clientId=client-a", { headers: { cookie: await login(db, "mixed-user@example.com") } }, env(db));
    expect(response.status).toBe(200);
  });

  it("does not show a client outside the viewable organizations when no legacy scope applies", async () => {
    const { db } = await seed();
    const response = await app.request("/api/consultations?clientId=client-b", { headers: { cookie: await login(db, "viewable-orgs@example.com") } }, env(db));
    expect(response.status).toBe(403);
  });
});
