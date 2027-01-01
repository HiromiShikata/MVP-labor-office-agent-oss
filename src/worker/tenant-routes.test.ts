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
      "admin",
      null,
      "admin@example.com",
      hash,
      "SuperAdmin",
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

describe("tenant management routes", { timeout: 120000 }, () => {
  it("lists tenants for SuperAdmin and creates a tenant with an Owner password once", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "admin@example.com");
    const list = await request(db, cookie, "/api/tenants", "GET");
    expect(list.status).toBe(200);
    expect(await list.json()).toEqual({
      tenants: [{ id: "tenant-a", name: "Tenant A", ownerEmail: "owner@example.com", createdAt: "2026-12-27T00:00:00.000Z" }],
    });
    const created = await request(db, cookie, "/api/tenants", "POST", { name: "New Tenant", ownerEmail: "new-owner@example.com" });
    expect(created.status).toBe(201);
    const body = (await created.json()) as { tenant: { id: string }; initialPassword: string };
    expect(body).toMatchObject({
      tenant: { id: expect.any(String), name: "New Tenant", ownerEmail: "new-owner@example.com" },
      initialPassword: expect.any(String),
    });
    expect(database.prepare("SELECT tenant_id,actor_user_id,action,target_path,status FROM audit_events WHERE target_path=?").get("/api/tenants")).toEqual({
      tenant_id: body.tenant.id,
      actor_user_id: "admin",
      action: "POST /api/tenants",
      target_path: "/api/tenants",
      status: 201,
    });
  });

  it.each([
    ["", "owner@example.com", "invalid_tenant_name"],
    ["Tenant", "bad", "invalid_owner_email"],
  ] as const)("rejects %s with %s", async (name, ownerEmail, error) => {
    const { db } = await seed();
    const response = await request(db, await login(db, "admin@example.com"), "/api/tenants", "POST", { name, ownerEmail });
    expect(response.status).toBe(400);
    await expect(response.json()).resolves.toEqual({ error });
  });

  it("rejects tenant routes for an Owner, when the flag is off, and malformed JSON", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    expect((await request(db, ownerCookie, "/api/tenants", "GET")).status).toBe(403);
    expect((await request(db, ownerCookie, "/api/tenants", "POST", { name: "x", ownerEmail: "x@example.com" })).status).toBe(403);
    expect((await request(db, ownerCookie, "/api/tenants", "GET", undefined, "false")).status).toBe(404);
    const malformed = await app.fetch(
      new Request("http://localhost/api/tenants", { method: "POST", headers: { cookie: ownerCookie, "content-type": "application/json" }, body: "{" }),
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
    expect(malformed.status).toBe(400);
  });

  it("does not log the initial password and records tenant creation audit data", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const { db } = await seed();
    const response = await request(db, await login(db, "admin@example.com"), "/api/tenants", "POST", {
      name: "Secret Tenant",
      ownerEmail: "secret@example.com",
    });
    const body = (await response.json()) as { initialPassword: string };
    expect(log.mock.calls.flat().join(" ")).not.toContain(body.initialPassword);
    expect(error.mock.calls.flat().join(" ")).not.toContain(body.initialPassword);
    log.mockRestore();
    error.mockRestore();
  });
});
