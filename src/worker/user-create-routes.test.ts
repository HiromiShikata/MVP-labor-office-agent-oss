import { webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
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
const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
  const hash = await new WebCryptoPasswordHasher().hash("password");
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", "2026-12-27T00:00:00.000Z");
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run(
      "owner-a",
      "tenant-a",
      "owner@example.com",
      hash,
      "Owner",
      "2026-12-27T00:00:00.000Z",
      "staff-a",
      "tenant-a",
      "staff@example.com",
      hash,
      null,
      "2026-12-27T00:00:00.000Z",
    );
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
const request = (db: D1, cookie: string, path: string, method: string, body?: unknown) =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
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

describe("user creation routes", { timeout: 120000 }, () => {
  it("pins existing GET /api/users fields and does not expose password hashes", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users", "GET");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      users: [
        { id: "owner-a", email: "owner@example.com", fixedRole: "Owner", roleIds: [], clientIds: [] },
        { id: "staff-a", email: "staff@example.com", fixedRole: null, roleIds: [], clientIds: [] },
      ],
    });
  });
  it("creates a staff user in the session tenant and returns the generated password once", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users", "POST", {
      name: "  New Staff  ",
      email: "new@example.com",
      roleIds: [],
      tenantId: "other-tenant",
    });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { user: { id: string }; initialPassword: string };
    expect(body).toMatchObject({
      user: { id: expect.any(String), name: "New Staff", email: "new@example.com", fixedRole: null, roleIds: [] },
      initialPassword: expect.any(String),
    });
    expect(database.prepare("SELECT tenant_id,actor_user_id,action,target_path,status FROM audit_events WHERE target_path=?").get("/api/users")).toEqual({
      tenant_id: "tenant-a",
      actor_user_id: "owner-a",
      action: "POST /api/users",
      target_path: "/api/users",
      status: 201,
    });
  });
  it("rejects a staff actor without user-and-role permission and a role from another tenant", async () => {
    const { db, database } = await seed();
    const denied = await request(db, await login(db, "staff@example.com"), "/api/users", "POST", { name: "Denied", email: "denied@example.com", roleIds: [] });
    expect(denied.status).toBe(403);
    await expect(denied.json()).resolves.toEqual({ error: "forbidden" });
    database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-b", "Tenant B", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-b", "tenant-b", "Other", "2026-12-27T00:00:00.000Z");
    const crossTenant = await request(db, await login(db, "owner@example.com"), "/api/users", "POST", {
      name: "Cross",
      email: "cross@example.com",
      roleIds: ["role-b"],
    });
    expect(crossTenant.status).toBe(400);
    await expect(crossTenant.json()).resolves.toEqual({ error: "role_not_found" });
  });
  it("does not log the initial password", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users", "POST", {
      name: "Audited",
      email: "audited@example.com",
      roleIds: [],
    });
    const body = (await response.json()) as { initialPassword: string };
    expect(response.status).toBe(201);
    expect(log.mock.calls.flat().join(" ")).not.toContain(body.initialPassword);
    expect(error.mock.calls.flat().join(" ")).not.toContain(body.initialPassword);
    log.mockRestore();
    error.mockRestore();
  });
});

describe("user creation grants only scopes the creating user holds", { timeout: 120000 }, () => {
  const seedRoles = (database: Sqlite) => {
    database.exec(`
      INSERT INTO roles(id,tenant_id,name,created_at) VALUES ('role-admin','tenant-a','Admin','2026-12-27T00:00:00.000Z'),('role-payroll','tenant-a','Payroll','2026-12-27T00:00:00.000Z');
      INSERT INTO role_scopes(role_id,scope) VALUES ('role-admin','user-and-role'),('role-payroll','procedure');
    `);
  };
  const newUserCount = (database: Sqlite) => (database.prepare("SELECT COUNT(*) AS n FROM users WHERE email=?").get("new@example.com") as { n: number }).n;
  const newUserRoleCount = (database: Sqlite) =>
    (database.prepare("SELECT COUNT(*) AS n FROM user_roles WHERE user_id IN (SELECT id FROM users WHERE email=?)").get("new@example.com") as { n: number }).n;
  const createBody = { name: "New Staff", email: "new@example.com", roleIds: ["role-payroll"] };

  it("refuses 403 and creates no user row when the creator lacks the granted role's scope", async () => {
    const { database, db } = await seed();
    seedRoles(database);
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "role-admin");
    const response = await request(db, await login(db, "staff@example.com"), "/api/users", "POST", createBody);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "scope_not_granted" });
    expect(newUserCount(database)).toBe(0);
    expect(newUserRoleCount(database)).toBe(0);
  });

  it("creates the user when the creator holds every scope of the granted role", async () => {
    const { database, db } = await seed();
    seedRoles(database);
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?),(?,?)").run("staff-a", "role-admin", "staff-a", "role-payroll");
    const response = await request(db, await login(db, "staff@example.com"), "/api/users", "POST", createBody);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ user: { email: "new@example.com", roleIds: ["role-payroll"] } });
    expect(newUserCount(database)).toBe(1);
  });

  it("keeps Owner able to grant any role", async () => {
    const { database, db } = await seed();
    seedRoles(database);
    const response = await request(db, await login(db, "owner@example.com"), "/api/users", "POST", createBody);
    expect(response.status).toBe(201);
    expect(newUserCount(database)).toBe(1);
  });
});
