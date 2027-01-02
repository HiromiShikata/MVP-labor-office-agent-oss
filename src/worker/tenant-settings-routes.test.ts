import { webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import app from "./index";

type Sqlite = {
  exec(sql: string): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
};
type D1 = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
type TenantSettings = { officeName: string; notificationEmail: string | null; consultationAutoAnswer: "unset" | "enabled" | "disabled" };

const DEFAULT_SETTINGS: TenantSettings = { officeName: "Tenant A", notificationEmail: null, consultationAutoAnswer: "unset" };
const migrations = fileURLToPath(new URL("../../migrations", import.meta.url));
const makeD1 = (database: Sqlite): D1 => ({
  prepare(sql) {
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
  async batch(statements) {
    for (const statement of statements) await statement.run();
    return [];
  },
});
const CREATED_AT = "2026-12-27T00:00:00.000Z";
const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
  const hash = await new WebCryptoPasswordHasher().hash("password");
  database
    .prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)")
    .run("tenant-a", "Tenant A", CREATED_AT, "tenant-b", "Tenant B", CREATED_AT);
  const insertUser = database.prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)");
  insertUser.run("owner-a", "tenant-a", "owner@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("staff-a", "tenant-a", "staff@example.com", hash, null, CREATED_AT);
  insertUser.run("staff-b", "tenant-a", "other@example.com", hash, null, CREATED_AT);
  insertUser.run("owner-b", "tenant-b", "owner-b@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("admin", null, "admin@example.com", hash, "SuperAdmin", CREATED_AT);
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("org-role", "tenant-a", "Organization", CREATED_AT);
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("org-role", "organization");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "org-role");
  return { database, db: makeD1(database) };
};
const login = async (db: D1, email: string) => {
  const response = await app.fetch(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "password" }),
    }),
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    } as never,
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const request = (db: D1, cookie: string, path: string, method: string, body?: unknown, enabled = "true") =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    {
      DB: db,
      TENANT_AUTH_ENABLED: enabled,
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
const anonymous = (db: D1, path: string, method: string, body?: unknown) =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: body === undefined ? {} : { "content-type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
const rowsOf = <T>(database: Sqlite, sql: string, ...values: unknown[]) => database.prepare(sql).all(...values) as T[];
const tenantName = (database: Sqlite, tenantId: string) => (database.prepare("SELECT name FROM tenants WHERE id=?").get(tenantId) as { name: string }).name;
const validBody = { officeName: "Labor Office", notificationEmail: null, consultationAutoAnswer: "unset" };

describe("tenant settings routes", { timeout: 120000 }, () => {
  it("returns the caller's tenant name and default settings to the Owner", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/tenant/settings", "GET");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(DEFAULT_SETTINGS);
  });

  it.each([
    ["a staff member with the organization scope", "staff@example.com"],
    ["a staff member with no role", "other@example.com"],
    ["the SuperAdmin", "admin@example.com"],
  ])("refuses GET and PUT to %s", async (_label, email) => {
    const { db, database } = await seed();
    const cookie = await login(db, email);
    const read = await request(db, cookie, "/api/tenant/settings", "GET");
    expect(read.status).toBe(403);
    await expect(read.json()).resolves.toEqual({ error: "forbidden" });
    const write = await request(db, cookie, "/api/tenant/settings", "PUT", { ...validBody, officeName: "Changed" });
    expect(write.status).toBe(403);
    await expect(write.json()).resolves.toEqual({ error: "forbidden" });
    expect(tenantName(database, "tenant-a")).toBe("Tenant A");
  });

  it("returns not found for GET and PUT when the tenant auth flag is off", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    expect((await request(db, cookie, "/api/tenant/settings", "GET", undefined, "false")).status).toBe(404);
    expect((await request(db, cookie, "/api/tenant/settings", "PUT", validBody, "false")).status).toBe(404);
    expect(tenantName(database, "tenant-a")).toBe("Tenant A");
  });

  it("returns unauthorized without a session for GET and PUT and changes nothing", async () => {
    const { db, database } = await seed();
    const read = await anonymous(db, "/api/tenant/settings", "GET");
    expect(read.status).toBe(401);
    await expect(read.json()).resolves.toEqual({ error: "unauthorized" });
    const write = await anonymous(db, "/api/tenant/settings", "PUT", { ...validBody, officeName: "Changed" });
    expect(write.status).toBe(401);
    await expect(write.json()).resolves.toEqual({ error: "unauthorized" });
    expect(tenantName(database, "tenant-a")).toBe("Tenant A");
  });

  it("stores each valid settings body and returns the same shape on PUT and on a second GET", async () => {
    const cases: Array<{ label: string; body: unknown; expected: TenantSettings }> = [
      {
        label: "all fields set",
        body: { officeName: "Labor Office", notificationEmail: "ops@example.com", consultationAutoAnswer: "enabled" },
        expected: { officeName: "Labor Office", notificationEmail: "ops@example.com", consultationAutoAnswer: "enabled" },
      },
      {
        label: "office name trimmed and email cleared",
        body: { officeName: "  Labor Office  ", notificationEmail: null, consultationAutoAnswer: "unset" },
        expected: { officeName: "Labor Office", notificationEmail: null, consultationAutoAnswer: "unset" },
      },
      {
        label: "office name of 64 characters with auto answer disabled",
        body: { officeName: "x".repeat(64), notificationEmail: null, consultationAutoAnswer: "disabled" },
        expected: { officeName: "x".repeat(64), notificationEmail: null, consultationAutoAnswer: "disabled" },
      },
    ];
    for (const testCase of cases) {
      const { db, database } = await seed();
      const cookie = await login(db, "owner@example.com");
      const put = await request(db, cookie, "/api/tenant/settings", "PUT", testCase.body);
      expect({ label: testCase.label, status: put.status, body: await put.json().catch(() => null) }).toEqual({
        label: testCase.label,
        status: 200,
        body: testCase.expected,
      });
      const read = await request(db, cookie, "/api/tenant/settings", "GET");
      expect({ label: testCase.label, status: read.status, body: await read.json().catch(() => null) }).toEqual({
        label: testCase.label,
        status: 200,
        body: testCase.expected,
      });
      expect(tenantName(database, "tenant-a")).toBe(testCase.expected.officeName);
    }
  });

  it.each([
    ["an empty office name", { officeName: "" }, "invalid_office_name"],
    ["a blank office name", { officeName: "   " }, "invalid_office_name"],
    ["an office name of 65 characters", { officeName: "x".repeat(65) }, "invalid_office_name"],
    ["a malformed notification email", { notificationEmail: "not-an-email" }, "invalid_notification_email"],
    ["an empty notification email string", { notificationEmail: "" }, "invalid_notification_email"],
    ["an unknown auto answer value", { consultationAutoAnswer: "maybe" }, "invalid_consultation_auto_answer"],
    ["an auto answer value in the wrong case", { consultationAutoAnswer: "Enabled" }, "invalid_consultation_auto_answer"],
  ])("rejects %s with 400 %s and keeps the stored settings", async (_label, override, error) => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const put = await request(db, cookie, "/api/tenant/settings", "PUT", { ...validBody, officeName: "Changed Name", ...override });
    expect(put.status).toBe(400);
    await expect(put.json()).resolves.toEqual({ error });
    const read = await request(db, cookie, "/api/tenant/settings", "GET");
    await expect(read.json()).resolves.toEqual(DEFAULT_SETTINGS);
    expect(tenantName(database, "tenant-a")).toBe("Tenant A");
  });

  it("writes only the caller's tenant and ignores a tenantId field in the body", async () => {
    const { db, database } = await seed();
    const put = await request(db, await login(db, "owner@example.com"), "/api/tenant/settings", "PUT", {
      ...validBody,
      officeName: "Renamed",
      tenantId: "tenant-b",
    });
    expect(put.status).toBe(200);
    expect(tenantName(database, "tenant-a")).toBe("Renamed");
    expect(tenantName(database, "tenant-b")).toBe("Tenant B");
    const otherRead = await request(db, await login(db, "owner-b@example.com"), "/api/tenant/settings", "GET");
    expect(otherRead.status).toBe(200);
    await expect(otherRead.json()).resolves.toEqual({ ...DEFAULT_SETTINGS, officeName: "Tenant B" });
  });

  it("records one tenant audit event for a successful PUT", async () => {
    const { db, database } = await seed();
    const put = await request(db, await login(db, "owner@example.com"), "/api/tenant/settings", "PUT", validBody);
    expect(put.status).toBe(200);
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,action,status FROM audit_events WHERE target_path=?", "/api/tenant/settings")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", action: "PUT /api/tenant/settings", status: 200 },
    ]);
  });

  it("gives the same state and 200 when the same PUT is sent twice", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const body = { officeName: "Labor Office", notificationEmail: "ops@example.com", consultationAutoAnswer: "enabled" };
    const first = await request(db, cookie, "/api/tenant/settings", "PUT", body);
    const second = await request(db, cookie, "/api/tenant/settings", "PUT", body);
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(body);
    const read = await request(db, cookie, "/api/tenant/settings", "GET");
    await expect(read.json()).resolves.toEqual(body);
    expect(tenantName(database, "tenant-a")).toBe("Labor Office");
  });
});
