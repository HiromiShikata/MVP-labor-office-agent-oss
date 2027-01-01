import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  close(): void;
};
type D1DatabaseLike = {
  prepare(sql: string): { bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> } };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
const createD1Database = (database: SqliteDatabase, shouldThrowOnPrepare: (sql: string) => boolean = () => false): D1DatabaseLike => {
  const prepare = (sql: string) => {
    if (shouldThrowOnPrepare(sql)) throw new Error("audit insert failed");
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
        return { results: database.prepare(sql).get(...values) as T[] };
      },
      async run() {
        database.prepare(sql).run(...values);
        return { success: true };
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
const seed = async (contractEndedAt: string | null, role: "Owner" | "SuperAdmin" | null = "Owner") => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { image, passwordHash: hash } = migratedTemplate();
  const database = new (createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase)(":memory:");
  database.deserialize(image);
  const now = new Date().toISOString();
  database.prepare("INSERT INTO tenants(id,name,created_at,contract_ended_at) VALUES (?,?,?,?)").run("tenant-a", "Tenant A", now, contractEndedAt);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("user-a", role === "SuperAdmin" ? null : "tenant-a", "user@example.test", hash, role, now);
  return { database, db: createD1Database(database), now };
};
const login = async (db: D1DatabaseLike) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "user@example.test", password: "password" }) },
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

describe("tenant data retention routes", () => {
  it("returns not_found when tenant auth is disabled", async () => {
    const response = await app.request("/api/tenant/data-export", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
  });

  it("returns unauthorized without a session when enabled", async () => {
    const response = await app.request("/api/tenant/data-export", undefined, {
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    } as never);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it.each(["SuperAdmin", null] as const)("forbids a %s user", async (role) => {
    const { database, db } = await seed(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), role);
    const response = await app.request("/api/tenant/data-export", { headers: { cookie: await login(db) } }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "forbidden" });
    database.close();
  });

  it("returns not_found when an Owner's tenant record no longer exists", async () => {
    const { database, db } = await seed(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    const cookie = await login(db);
    database.exec("PRAGMA foreign_keys = OFF");
    database.prepare("DELETE FROM tenants WHERE id=?").run("tenant-a");

    const response = await app.request("/api/tenant/data-export", { headers: { cookie } }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
    database.close();
  });

  it("returns audit_write_failed when recording an Owner export audit event fails", async () => {
    const { database, db } = await seed(new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString());
    const cookie = await login(db);
    const failingDb = createD1Database(database, (sql) => sql.startsWith("INSERT INTO audit_events"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);

    try {
      const response = await app.request("/api/tenant/data-export", { headers: { cookie } }, {
        DB: failingDb,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
        TWO_FACTOR_ISSUER: "Labor Office",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      } as never);
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: "audit_write_failed" });
      expect(consoleError).toHaveBeenCalled();
    } finally {
      consoleError.mockRestore();
      database.close();
    }
  });

  it.each([
    ["available", new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString(), 200, undefined],
    ["active", null, 409, "export_unavailable"],
    ["due", new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString(), 409, "export_unavailable"],
  ] as const)("handles an Owner whose contract is %s", async (_window, contractEndedAt, status, error) => {
    const { database, db } = await seed(contractEndedAt);
    const response = await app.request("/api/tenant/data-export", { headers: { cookie: await login(db) } }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect(response.status).toBe(status);
    if (error) await expect(response.json()).resolves.toEqual({ error });
    if (status === 200) {
      const body = (await response.json()) as { tenant: { id: string } };
      expect(body.tenant.id).toBe("tenant-a");
      expect(response.headers.get("content-disposition")).toMatch(/^attachment/);
      expect(
        database
          .prepare("SELECT action,target_path,status FROM audit_events WHERE tenant_id=? AND action=? AND target_path=? AND status=?")
          .get("tenant-a", "tenant.data.export", "/api/tenant/data-export", 200),
      ).toEqual({
        action: "tenant.data.export",
        target_path: "/api/tenant/data-export",
        status: 200,
      });
    }
    database.close();
  });

  it("runs the scheduled sweep only when the flag is enabled", async () => {
    for (const enabled of ["false", "true"] as const) {
      const contractEndedAt = new Date(Date.now() - 91 * 24 * 60 * 60 * 1000).toISOString();
      const { database, db } = await seed(contractEndedAt);
      await app.scheduled({ scheduledTime: Date.now(), cron: "17 3 * * *" }, { DB: db, TENANT_AUTH_ENABLED: enabled } as never);
      expect(database.prepare("SELECT id FROM tenants WHERE id=?").get("tenant-a")).toEqual(enabled === "true" ? undefined : { id: "tenant-a" });
      database.close();
    }
  });
});
