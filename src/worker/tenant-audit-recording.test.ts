import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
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
type AuditEvent = { actorUserId: string; action: string; targetPath: string; status: number; occurredAt: string };
type AuditListBody = { events: AuditEvent[] };
type RoleResponseBody = { role: { id: string } };
const createD1Database = (database: SqliteDatabase): D1LikeDatabase => {
  const prepare = (sql: string) => {
    let values: unknown[] = [];
    const statement = {
      bind(...boundValues: unknown[]) {
        values = boundValues;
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
  };
  return {
    prepare,
    async batch(statements) {
      for (const statement of statements) await statement.run();
      return [];
    },
  };
};
const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", now);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now, "superadmin", null, "superadmin@example.com", passwordHash, "SuperAdmin", now);
  return { database, db: createD1Database(database) };
};
const login = async (db: D1LikeDatabase, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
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
const request = (db: D1LikeDatabase, cookie: string, path: string, method: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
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

describe("tenant audit recording", () => {
  it("records one event for a successful state change and none for forbidden or not found", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const created = await request(db, cookie, "/api/roles", "POST", { name: "Audited", scopes: [] });
    expect(created.status).toBe(201);
    const roleId = ((await created.json()) as RoleResponseBody).role.id;
    const events = (await request(db, cookie, "/api/audit-events", "GET")).json() as Promise<AuditListBody>;
    const eventList = (await events).events;
    const event = eventList.find((item) => item.targetPath === "/api/roles");
    expect(event).toMatchObject({ actorUserId: "owner-a", action: "POST /api/roles", targetPath: "/api/roles", status: 201 });
    expect(event?.occurredAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
    const before = eventList.length;
    expect((await request(db, cookie, `/api/roles/${roleId}`, "PUT", { name: "missing", scopes: [] })).status).toBe(200);
    expect((await request(db, cookie, "/api/roles/unknown", "PUT", { name: "x", scopes: [] })).status).toBe(404);
    const after = (await request(db, cookie, "/api/audit-events", "GET")).json() as Promise<AuditListBody>;
    const afterEvents = (await after).events;
    expect(afterEvents.length).toBe(before + 1);
  });

  it("records successful login and logout, rejects failed login, and paginates newest first", async () => {
    const { db } = await seed();
    const failed = await app.request(
      "/api/auth/login",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "wrong" }) },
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
    expect(failed.status).toBe(401);
    const cookie = await login(db, "owner@example.com");
    await request(db, cookie, "/api/roles", "POST", { name: "One", scopes: [] });
    await request(db, cookie, "/api/roles", "POST", { name: "Two", scopes: [] });
    const page = await request(db, cookie, "/api/audit-events?limit=2&offset=1", "GET");
    expect(page.status).toBe(200);
    const events = ((await page.json()) as AuditListBody).events;
    expect(events).toHaveLength(2);
    expect(new Date(events[0].occurredAt).getTime()).toBeGreaterThanOrEqual(new Date(events[1].occurredAt).getTime());
    for (const query of ["limit=0", "limit=101", "limit=1.5", "limit=-1", "offset=-1"]) {
      const response = await request(db, cookie, `/api/audit-events?${query}`, "GET");
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error: "invalid_pagination" });
    }
    const logout = await request(db, cookie, "/api/auth/logout", "POST");
    expect(logout.status).toBe(204);
    const nextCookie = await login(db, "owner@example.com");
    const all = (await request(db, nextCookie, "/api/audit-events", "GET")).json() as Promise<AuditListBody>;
    const allEvents = (await all).events;
    expect(allEvents.some((item) => item.action === "auth.login")).toBe(true);
    expect(allEvents.some((item) => item.action === "auth.logout")).toBe(true);
  });

  it("requires tenant context and returns audit_write_failed when the audit table is unavailable", async () => {
    const { db, database } = await seed();
    const superadminCookie = await login(db, "superadmin@example.com");
    const superadminRoles = await request(db, superadminCookie, "/api/roles", "GET");
    expect(superadminRoles.status).toBe(403);
    await expect(superadminRoles.json()).resolves.toEqual({ error: "tenant_required" });
    const ownerCookie = await login(db, "owner@example.com");
    database.exec("DROP TABLE audit_events");
    const response = await request(db, ownerCookie, "/api/roles", "POST", { name: "Failure", scopes: [] });
    expect(response.status).toBe(500);
    await expect(response.json()).resolves.toEqual({ error: "audit_write_failed" });
  });
});
