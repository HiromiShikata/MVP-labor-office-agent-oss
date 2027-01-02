import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { D1TenantDataRepository } from "../adapter/d1/D1TenantDataRepository";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  deserialize(image: Uint8Array): void;
  exec(sql: string): void;
  prepare(sql: string): { run(...values: unknown[]): unknown; get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[] };
};
const nextTick = () => new Promise<void>((resolve) => setImmediate(resolve));
type D1StatementLike = { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown>; runSync(): unknown };
type D1DatabaseLike = {
  prepare(sql: string): { bind(...values: unknown[]): D1StatementLike };
  batch(statements: D1StatementLike[]): Promise<unknown[]>;
};
const createD1 = (database: SqliteDatabase): D1DatabaseLike => ({
  prepare(sql) {
    let values: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async first<T>() {
        await nextTick();
        return (database.prepare(sql).get(...values) as T | undefined) ?? null;
      },
      async all<T>() {
        await nextTick();
        return { results: database.prepare(sql).all(...values) as T[] };
      },
      async run() {
        await nextTick();
        return statement.runSync();
      },
      runSync() {
        const result = database.prepare(sql).run(...values) as { changes: number };
        return { success: true, meta: { changes: result.changes } };
      },
    };
    return statement;
  },
  async batch(statements) {
    await nextTick();
    database.exec("BEGIN");
    try {
      const results = statements.map((statement) => statement.runSync());
      database.exec("COMMIT");
      return results;
    } catch (error) {
      database.exec("ROLLBACK");
      throw error;
    }
  },
});
const seed = () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { image, passwordHash } = migratedTemplate();
  const database = new (createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase)(":memory:");
  database.deserialize(image);
  const now = "2026-12-28T00:00:00.000Z";
  database
    .prepare("INSERT INTO tenants(id,name,created_at,contract_ended_at) VALUES (?,?,?,?)")
    .run("tenant-a", "Tenant A", now, new Date(Date.parse(now) - 10 * 24 * 60 * 60 * 1000).toISOString());
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.test", passwordHash, "Owner", now);
  return { database, db: createD1(database) };
};
const login = async (db: D1DatabaseLike) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.test", password: "password" }) },
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

describe("terms consent audit and retention", () => {
  it("C7 records a consent audit event through the existing audit route", async () => {
    const { db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    const response = await app.request(
      "/api/terms/consents",
      {
        method: "POST",
        headers: { cookie: await login(db), "content-type": "application/json" },
        body: JSON.stringify({ kind: "terms-of-service", name: "2026-12" }),
      },
      {
        DB: db,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      } as never,
    );
    expect(response.status).toBe(201);
    const events = await app.request("/api/audit-events", { headers: { cookie: await login(db) } }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect((await events.json()).events).toEqual(
      expect.arrayContaining([expect.objectContaining({ action: "POST /api/terms/consents", targetPath: "/api/terms/consents", status: 201 })]),
    );
  });

  it("C7 saves no consent when its audit event cannot be written, so the 500 response leaves no consent behind", async () => {
    const { database, db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    const cookie = await login(db);
    database.exec("CREATE TRIGGER fail_audit_insert BEFORE INSERT ON audit_events BEGIN SELECT RAISE(ABORT, 'audit unavailable'); END;");
    const response = await app.request(
      "/api/terms/consents",
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ kind: "terms-of-service", name: "2026-12" }),
      },
      {
        DB: db,
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      } as never,
    );
    expect(response.status).toBe(500);
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents").get()).toEqual({ count: 0 });
  });

  it("C7 includes tenant consents with kind, name, and consentedAt in the existing export", async () => {
    const { db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    await db
      .prepare("INSERT INTO terms_consents(id,tenant_id,user_id,terms_version_id,consented_at) VALUES (?,?,?,?,?)")
      .bind("consent-a", "tenant-a", "owner-a", "version-a", "2026-12-28T00:00:00.000Z")
      .run();
    const response = await app.request("/api/tenant/data-export", { headers: { cookie: await login(db) } }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ consents: [{ kind: "terms-of-service", name: "2026-12", consentedAt: expect.any(String) }] });
  });

  it("C7 removes a tenant's TermsConsent rows once the 90-day post-contract-end deletion is due", async () => {
    const { database, db } = seed();
    database.exec(
      "UPDATE tenants SET contract_ended_at='2026-01-01T00:00:00.000Z' WHERE id='tenant-a';" +
        "INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('version-a','terms-of-service','2026-12','2026-12-01T00:00:00.000Z','body-a');" +
        "INSERT INTO terms_consents(id,tenant_id,user_id,terms_version_id,consented_at) VALUES ('consent-a','tenant-a','owner-a','version-a','2026-01-02T00:00:00.000Z');",
    );
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents WHERE tenant_id=?").get("tenant-a")).toEqual({ count: 1 });
    const response = await app.scheduled({ scheduledTime: Date.parse("2026-04-02T03:17:00.000Z"), cron: "17 3 * * *" }, {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never);
    expect(response).toBeUndefined();
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents WHERE tenant_id=?").get("tenant-a")).toEqual({ count: 0 });
  });

  it("C7 keeps every tenant row when a later statement of the one-batch tenant deletion fails", async () => {
    const { database, db } = seed();
    database.exec(
      "UPDATE tenants SET contract_ended_at='2026-01-01T00:00:00.000Z' WHERE id='tenant-a';" +
        "INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('version-a','terms-of-service','2026-12','2026-12-01T00:00:00.000Z','body-a');" +
        "INSERT INTO terms_consents(id,tenant_id,user_id,terms_version_id,consented_at) VALUES ('consent-a','tenant-a','owner-a','version-a','2026-01-02T00:00:00.000Z');" +
        "CREATE TRIGGER fail_terms_consent_delete BEFORE DELETE ON terms_consents BEGIN SELECT RAISE(ABORT, 'consent delete unavailable'); END;",
    );
    await expect(new D1TenantDataRepository(db as never).deleteTenantData("tenant-a")).rejects.toThrow(/consent delete unavailable/);
    expect(database.prepare("SELECT COUNT(*) AS count FROM users WHERE tenant_id=?").get("tenant-a")).toEqual({ count: 1 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents WHERE tenant_id=?").get("tenant-a")).toEqual({ count: 1 });
    expect(database.prepare("SELECT COUNT(*) AS count FROM tenants WHERE id=?").get("tenant-a")).toEqual({ count: 1 });
  });
});
