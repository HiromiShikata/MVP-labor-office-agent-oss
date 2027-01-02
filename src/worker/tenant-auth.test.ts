import { describe, expect, it } from "vitest";
import app from "./index";

describe("tenant authentication routes", () => {
  it.each(["/api/auth/login", "/api/auth/logout"])("returns not_found with the flag off when Basic auth is supplied: %s", async (path) => {
    const response = await app.request(
      path,
      {
        method: "POST",
        headers: { authorization: `Basic ${btoa("office:secret")}`, "content-type": "application/json" },
        body: JSON.stringify({ email: "owner@example.com", password: "password" }),
      },
      { TENANT_AUTH_ENABLED: "false", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } as never,
    );
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
  });

  it("requires a session rather than Basic auth when enabled", async () => {
    const response = await app.request("/api/consultations?clientId=client-a", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it.each(["/health", "/api/notice"])("keeps %s public when enabled", async (path) => {
    const response = await app.request(path, {}, {
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    } as never);
    expect(response.status).toBe(200);
  });
});

import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { migratedTemplate } from "../migrated-database-template";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
};

type D1LikeDatabase = {
  prepare(sql: string): {
    bind(...values: unknown[]): {
      first<T>(): Promise<T | null>;
      all<T>(): Promise<{ results: T[] }>;
      run(): Promise<unknown>;
    };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};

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

const seedTenantDatabase = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "p", "m", "i", "e", now, "tenant-a", "client-b", "Client B", "p", "m", "i", "e", now, "tenant-b");
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now, "superadmin", null, "superadmin@example.com", passwordHash, "SuperAdmin", now);
  database.prepare("INSERT INTO grant_courses(id,course_name,source_url) VALUES (?,?,?)").run("course-1", "Course 1", "https://example.com/course-1");
  database
    .prepare("INSERT INTO grant_course_requirements(course_id,requirement_text,confirmable_by) VALUES (?,?,?)")
    .run("course-1", "Employee record", "employee_records");
  database.prepare("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?)").run("employee-b", "client-b", "Employee B");
  for (const [id, clientId] of [
    ["procedure-a", "client-a"],
    ["procedure-b", "client-b"],
  ]) {
    database.prepare("INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES (?,?,?,?,?)").run(id, clientId, "acquisition", "drafted", now);
    database
      .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
      .run(`${id}-draft`, id, "shaho-acquisition-v1", "{}", JSON.stringify({ errors: [] }), "drafted");
  }
  database
    .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
    .run("consultation-b", "client-b", "Question", "replied", now, now, "answer", "[]");
  database
    .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("answer-b", "consultation-b", "Answer", 0.9, "answer", null, now);
  return { database, db: createD1Database(database) };
};

const loginCookie = async (db: D1LikeDatabase, email: string) => {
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
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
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
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

const tenantRequest = (db: D1LikeDatabase, cookie: string, path: string, body: unknown) =>
  app.request(path, { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify(body) }, {
    DB: db,
    TENANT_AUTH_ENABLED: "true",
    TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
    TWO_FACTOR_ISSUER: "Labor Office",
    LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
    LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
    LOGIN_THROTTLE_WINDOW_SECONDS: "60",
    LOGIN_THROTTLE_LOCK_SECONDS: "300",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
  } as never);

it("G1 forbids an Owner from generating grant candidates for another tenant", async () => {
  const { database, db } = await seedTenantDatabase();
  const cookie = await loginCookie(db, "owner@example.com");
  const response = await tenantRequest(db, cookie, "/api/grant-candidates/generate", { clientId: "client-b" });
  expect(response.status).toBe(403);
  await expect(response.json()).resolves.toEqual({ error: "forbidden" });
  expect(database.prepare("SELECT COUNT(*) AS count FROM grant_candidates WHERE client_id=?").get("client-b")).toEqual({ count: 0 });
});

it("G2 forbids cross-tenant bulk approval but permits the Owner's tenant", async () => {
  const { database, db } = await seedTenantDatabase();
  const cookie = await loginCookie(db, "owner@example.com");
  const crossTenant = await tenantRequest(db, cookie, "/api/procedures/bulk-approve?clientId=client-b", { procedureCaseIds: ["procedure-b"] });
  expect(crossTenant.status).toBe(403);
  expect(database.prepare("SELECT status FROM procedure_cases WHERE id=?").get("procedure-b")).toEqual({ status: "drafted" });
  const ownTenant = await tenantRequest(db, cookie, "/api/procedures/bulk-approve?clientId=client-a", { procedureCaseIds: ["procedure-a"] });
  expect(ownTenant.status).not.toBe(403);
});

it("G3 forbids an Owner and SuperAdmin from approving another tenant's consultation", async () => {
  const { database, db } = await seedTenantDatabase();
  const ownerCookie = await loginCookie(db, "owner@example.com");
  const ownerResponse = await tenantRequest(db, ownerCookie, "/api/consultations/consultation-b/approve?clientId=client-b", {});
  expect(ownerResponse.status).toBe(403);
  expect(database.prepare("SELECT status FROM consultations WHERE id=?").get("consultation-b")).toEqual({ status: "replied" });
  const superAdminCookie = await loginCookie(db, "superadmin@example.com");
  const superAdminResponse = await tenantRequest(db, superAdminCookie, "/api/consultations/consultation-b/approve?clientId=client-b", {});
  expect(superAdminResponse.status).toBe(403);
  expect(database.prepare("SELECT status FROM consultations WHERE id=?").get("consultation-b")).toEqual({ status: "replied" });
});
