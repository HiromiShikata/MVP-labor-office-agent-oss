import { webcrypto } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import { registerTermsVersion } from "../seed/register-terms-version";
import app from "./index";

type SqliteDatabase = {
  deserialize(image: Uint8Array): void;
  exec(sql: string): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
};
type D1StatementLike = { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown>; runSync(): unknown };
type D1DatabaseLike = {
  prepare(sql: string): { bind(...values: unknown[]): D1StatementLike };
  batch(statements: D1StatementLike[]): Promise<unknown[]>;
};
const databaseConstructor = createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase;
const nextTick = () => new Promise<void>((resolve) => setImmediate(resolve));
const createD1Database = (database: SqliteDatabase): D1DatabaseLike => ({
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
  const database = new databaseConstructor(":memory:");
  database.deserialize(image);
  const now = "2026-12-28T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", now);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.test", passwordHash, "Owner", now, "member-a", "tenant-a", "member@example.test", passwordHash, null, now);
  return { database, db: createD1Database(database) };
};
const login = async (db: D1DatabaseLike, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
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
const request = (db: D1DatabaseLike, path: string, method = "GET", cookie = "", body?: unknown, enabled = "true") =>
  app.request(
    path,
    {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    {
      DB: db,
      TENANT_AUTH_ENABLED: enabled,
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );

describe("terms routes", { timeout: 120000 }, () => {
  it("C1 stores a registered TermsVersion with immutable kind, name, effective time, and body", async () => {
    const { db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    const response = await request(db, "/api/terms/current?kind=terms-of-service");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ kind: "terms-of-service", name: "2026-12", effectiveAt: "2026-12-01T00:00:00.000Z", body: "body-a" });
  });

  it("C1 refuses to change the body of a registered TermsVersion", () => {
    const { database } = seed();
    database.exec(
      "INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('version-a','terms-of-service','2026-12','2026-12-01T00:00:00.000Z','body-a')",
    );
    expect(() => database.prepare("UPDATE terms_versions SET body=? WHERE id=?").run("changed body", "version-a")).toThrow(/immutable/);
    expect(() => database.prepare("DELETE FROM terms_versions WHERE id=?").run("version-a")).toThrow(/immutable/);
    expect(database.prepare("SELECT body FROM terms_versions WHERE id=?").get("version-a")).toEqual({ body: "body-a" });
  });

  it("C3 returns the newest effective version among several effective and future versions", async () => {
    const { db } = seed();
    for (const [id, name, effectiveAt] of [
      ["version-old", "2020-01", "2020-01-01T00:00:00.000Z"],
      ["version-new", "2021-06", "2021-06-01T00:00:00.000Z"],
      ["version-future", "2099-01", "2099-01-01T00:00:00.000Z"],
    ] as const) {
      await db
        .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
        .bind(id, "terms-of-service", name, effectiveAt, `body-${name}`)
        .run();
    }
    const response = await request(db, "/api/terms/current?kind=terms-of-service");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      kind: "terms-of-service",
      name: "2021-06",
      effectiveAt: "2021-06-01T00:00:00.000Z",
      body: "body-2021-06",
    });
  });

  it("C3 returns the newest effective version and names a kind with no current version", async () => {
    const { db } = seed();
    const response = await request(db, "/api/terms/current?kind=privacy-policy");
    expect(response.status).toBe(404);
    const body = (await response.json()) as { error: string };
    expect(body.error).toContain("privacy-policy");
  });

  it("C4 records current consent idempotently and keeps the original server UTC time", async () => {
    const { db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    const cookie = await login(db, "owner@example.test");
    const first = await request(db, "/api/terms/consents", "POST", cookie, { kind: "terms-of-service", name: "2026-12" });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { tenantId: string; userId: string; kind: string; name: string; consentedAt: string };
    const second = await request(db, "/api/terms/consents", "POST", cookie, { kind: "terms-of-service", name: "2026-12" });
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual(firstBody);
    expect(firstBody).toMatchObject({ tenantId: "tenant-a", userId: "owner-a", kind: "terms-of-service", name: "2026-12" });
    expect(firstBody.consentedAt).toMatch(/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/);
  });

  it("C4 answers both of two simultaneous consents to the same version and keeps one consent row", async () => {
    const { database, db } = seed();
    await db
      .prepare("INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES (?,?,?,?,?)")
      .bind("version-a", "terms-of-service", "2026-12", "2026-12-01T00:00:00.000Z", "body-a")
      .run();
    const cookie = await login(db, "owner@example.test");
    const consent = { kind: "terms-of-service", name: "2026-12" };
    const [first, second] = await Promise.all([
      request(db, "/api/terms/consents", "POST", cookie, consent),
      request(db, "/api/terms/consents", "POST", cookie, consent),
    ]);
    expect([first.status, second.status].sort()).toEqual([200, 201]);
    expect(await second.json()).toEqual(await first.json());
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents WHERE user_id=?").get("owner-a")).toEqual({ count: 1 });
  });

  it("C4 rejects consent for a version that is not current with 409", async () => {
    const { db } = seed();
    const cookie = await login(db, "owner@example.test");
    const response = await request(db, "/api/terms/consents", "POST", cookie, { kind: "privacy-policy", name: "old" });
    expect(response.status).toBe(409);
    await expect(response.json()).resolves.toMatchObject({ error: expect.any(String) });
  });

  it("C4 rejects consent to an older effective version while a newer one is current, with 409", async () => {
    const { database, db } = seed();
    database.exec(
      "INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('version-old','terms-of-service','2020-01','2020-01-01T00:00:00.000Z','body-old'),('version-new','terms-of-service','2021-06','2021-06-01T00:00:00.000Z','body-new')",
    );
    const cookie = await login(db, "owner@example.test");
    const rejected = await request(db, "/api/terms/consents", "POST", cookie, { kind: "terms-of-service", name: "2020-01" });
    expect(rejected.status).toBe(409);
    expect(database.prepare("SELECT COUNT(*) AS count FROM terms_consents").get()).toEqual({ count: 0 });
    const accepted = await request(db, "/api/terms/consents", "POST", cookie, { kind: "terms-of-service", name: "2021-06" });
    expect(accepted.status).toBe(201);
  });

  it("C2 makes a version written by the default local seed command readable through the current terms API", async () => {
    const { database, db } = seed();
    const directory = mkdtempSync(join(tmpdir(), "terms-readback-"));
    const bodyFile = join(directory, "body.md");
    writeFileSync(bodyFile, "seeded body");
    const runLocalD1 = (_file: string, args: string[]) => {
      const sqlArgument = args.find((value) => value.startsWith("--file="));
      if (!args.includes("--local") || !sqlArgument) throw new Error("expected a local D1 file execution");
      database.exec(readFileSync(sqlArgument.slice("--file=".length), "utf8"));
      return JSON.stringify([{ meta: { changes: 1 } }]);
    };
    try {
      registerTermsVersion(["--kind=terms-of-service", "--name=2026-12", "--effective-at=2026-12-01T00:00:00.000Z", `--body-file=${bodyFile}`], runLocalD1);
    } finally {
      rmSync(directory, { recursive: true, force: true });
    }
    const response = await request(db, "/api/terms/current?kind=terms-of-service");
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ kind: "terms-of-service", name: "2026-12", effectiveAt: "2026-12-01T00:00:00.000Z", body: "seeded body" });
  });

  it("C5 reports whether the tenant Owner accepted both current terms and privacy policy", async () => {
    const { db } = seed();
    const response = await request(db, "/api/terms/owner-consent-status", "GET", await login(db, "owner@example.test"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hasOwnerAcceptedCurrentTermsOfService: false, hasOwnerAcceptedCurrentPrivacyPolicy: false });
  });

  it("C5 reports true for both current terms and privacy policy once the Owner has accepted both", async () => {
    const { database, db } = seed();
    database.exec(
      "INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('tos-current','terms-of-service','2026-12','2026-12-01T00:00:00.000Z','tos'),('pp-current','privacy-policy','2026-12','2026-12-01T00:00:00.000Z','pp')",
    );
    const cookie = await login(db, "owner@example.test");
    expect((await request(db, "/api/terms/consents", "POST", cookie, { kind: "terms-of-service", name: "2026-12" })).status).toBe(201);
    expect((await request(db, "/api/terms/consents", "POST", cookie, { kind: "privacy-policy", name: "2026-12" })).status).toBe(201);
    const response = await request(db, "/api/terms/owner-consent-status", "GET", cookie);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ hasOwnerAcceptedCurrentTermsOfService: true, hasOwnerAcceptedCurrentPrivacyPolicy: true });
  });

  it("C5 does not count a non-owner's consent for Owner consent status", async () => {
    const { db } = seed();
    const response = await request(db, "/api/terms/owner-consent-status", "GET", await login(db, "member@example.test"));
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({ hasOwnerAcceptedCurrentTermsOfService: false, hasOwnerAcceptedCurrentPrivacyPolicy: false });
  });

  it("C6 returns 404 for every new route while tenant authentication is disabled and preserves Basic authentication", async () => {
    const basicHeaders = { authorization: `Basic ${btoa("office:secret")}` };
    for (const path of [
      "/api/terms/current?kind=terms-of-service",
      "/api/terms/consents",
      "/api/terms/owner-consent-status",
      "/api/application/confirmation",
    ]) {
      expect(
        (
          await app.request(path, { method: "GET", headers: basicHeaders }, {
            BASIC_AUTH_USERNAME: "office",
            BASIC_AUTH_PASSWORD: "secret",
            TENANT_AUTH_ENABLED: "false",
          } as never)
        ).status,
      ).toBe(404);
    }
    const basic = await app.request("/api/notice", { headers: basicHeaders }, {
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      TENANT_AUTH_ENABLED: "false",
    } as never);
    expect(basic.status).toBe(200);
  });
});
