import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  exec(sql: string): void;
  deserialize(image: Uint8Array): void;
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
type ImportRow = { line: number; status: "ok" | "error"; errors: string[] };
type ImportBody = { rows: ImportRow[]; importedCount: number; uploadRecordId: string | null };
type ExpectedRow = { line: number; status: "ok" | "error"; errors: string[] };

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
  database.deserialize(migratedTemplate().image);
  const hash = migratedTemplate().passwordHash;
  database
    .prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)")
    .run("tenant-a", "Tenant A", CREATED_AT, "tenant-b", "Tenant B", CREATED_AT);
  const insertUser = database.prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)");
  insertUser.run("owner-a", "tenant-a", "owner@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("staff-a", "tenant-a", "staff@example.com", hash, null, CREATED_AT);
  insertUser.run("owner-b", "tenant-b", "owner-b@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("admin", null, "admin@example.com", hash, "SuperAdmin", CREATED_AT);
  const insertClient = database.prepare(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
  );
  insertClient.run("client-a", "Client A", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  insertClient.run("client-b", "Client B", "Tokyo", "Chiyoda", "Retail", "1-9", CREATED_AT, "tenant-b");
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
const anonymous = (db: D1, path: string, method: string, body: unknown) =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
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
const countOf = (database: Sqlite, sql: string, ...values: unknown[]) => (database.prepare(sql).get(...values) as { count: number }).count;
const clientHeader = "name,prefecture,municipality,industry,employee_band";
const csvOf = (...dataRows: string[]) => [clientHeader, ...dataRows].join("\n");
const manyRowsCsv = (count: number) => csvOf(...Array.from({ length: count }, (_, index) => `Client ${index},Chiba,Katsuura,Service,1-9`));
const validCsv = csvOf("New Client,Osaka,Osaka,Technology,10-49", "Second Client,Tokyo,Shinjuku,Retail,50-99");
const sortRows = (rows: ExpectedRow[]) => rows.map((row) => ({ line: row.line, status: row.status, errors: [...row.errors].sort() }));

describe("client import routes", { timeout: 120000 }, () => {
  it("imports valid clients for the owner and records the upload and audit event", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", { csv: validCsv, confirm: true });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect(body.importedCount).toBe(2);
    expect(body.uploadRecordId).toEqual(expect.any(String));
    expect(body.rows).toEqual([
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "ok", errors: [] },
    ]);
    expect(
      rowsOf(
        database,
        "SELECT name,prefecture,municipality,industry,employee_band,tenant_id FROM clients WHERE name IN ('New Client','Second Client') ORDER BY name",
      ),
    ).toEqual([
      { name: "New Client", prefecture: "Osaka", municipality: "Osaka", industry: "Technology", employee_band: "10-49", tenant_id: "tenant-a" },
      { name: "Second Client", prefecture: "Tokyo", municipality: "Shinjuku", industry: "Retail", employee_band: "50-99", tenant_id: "tenant-a" },
    ]);
    expect(rowsOf(database, "SELECT id,tenant_id,actor_user_id,row_count,imported_count FROM upload_records")).toEqual([
      { id: body.uploadRecordId, tenant_id: "tenant-a", actor_user_id: "owner-a", row_count: 2, imported_count: 2 },
    ]);
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,action,status FROM audit_events WHERE target_path=?", "/api/clients/import")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", action: "POST /api/clients/import", status: 200 },
    ]);
  });

  it("validates clients but writes nothing when confirm is false", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", { csv: validCsv, confirm: false });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect({ rows: sortRows(body.rows), importedCount: body.importedCount, uploadRecordId: body.uploadRecordId }).toEqual({
      rows: [
        { line: 2, status: "ok", errors: [] },
        { line: 3, status: "ok", errors: [] },
      ],
      importedCount: 0,
      uploadRecordId: null,
    });
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE name IN ('New Client','Second Client')")).toBe(0);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
  });

  it("returns row errors and writes nothing when any client row is invalid", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", {
      csv: csvOf("Valid Client,Osaka,Osaka,Technology,10-49", ",Tokyo,Shinjuku,Retail,50-99"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    const body = (await response.json()) as ImportBody & { error: string };
    expect(body.error).toBe("rows_invalid");
    expect(body.importedCount).toBe(0);
    expect(body.uploadRecordId).toBeNull();
    expect(body.rows[0]).toEqual({ line: 2, status: "ok", errors: [] });
    expect(body.rows[1].line).toBe(3);
    expect(body.rows[1].status).toBe("error");
    expect(body.rows[1].errors.length).toBeGreaterThan(0);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE name='Valid Client'")).toBe(0);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
  });

  it("reports the physical line of an invalid row after a quoted newline", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", {
      csv: csvOf('"Taro\nSan",Chiba,Katsuura,Service,1-9', ",Tokyo,Chiyoda,Retail,1-9"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    const body = (await response.json()) as ImportBody & { error: string };
    expect(body.error).toBe("rows_invalid");
    const invalidRow = body.rows.find((row) => row.status === "error");
    expect(invalidRow).toMatchObject({ line: 4, status: "error" });
    expect(invalidRow?.errors.length).toBeGreaterThan(0);
  });

  it("rejects a client name that already exists in the caller's tenant", async () => {
    const cases: Array<{ confirm: boolean; status: number; error?: string; importedCount: number; uploadRecordId: string | null }> = [
      { confirm: true, status: 422, error: "rows_invalid", importedCount: 0, uploadRecordId: null },
      { confirm: false, status: 200, importedCount: 0, uploadRecordId: null },
    ];
    for (const testCase of cases) {
      const { db, database } = await seed();
      const beforeCount = countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a'");
      const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", {
        csv: csvOf("Client A,Osaka,Osaka,Technology,10-49"),
        confirm: testCase.confirm,
      });
      expect(response.status).toBe(testCase.status);
      const body = (await response.json()) as ImportBody & { error?: string };
      if (testCase.error) expect(body.error).toBe(testCase.error);
      expect(body.importedCount).toBe(testCase.importedCount);
      expect(body.uploadRecordId).toBe(testCase.uploadRecordId);
      expect(body.rows).toHaveLength(1);
      expect(body.rows[0].line).toBe(2);
      expect(body.rows[0].status).toBe("error");
      expect(body.rows[0].errors.length).toBeGreaterThan(0);
      expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a'")).toBe(beforeCount);
      expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
    }
  });

  it("rejects importing the same valid client file twice", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const firstResponse = await request(db, cookie, "/api/clients/import", "POST", { csv: validCsv, confirm: true });
    expect(firstResponse.status).toBe(200);
    const firstBody = (await firstResponse.json()) as ImportBody;
    expect(firstBody.importedCount).toBe(2);
    const firstClientCount = countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a'");

    const secondResponse = await request(db, cookie, "/api/clients/import", "POST", { csv: validCsv, confirm: true });
    expect(secondResponse.status).toBe(422);
    const secondBody = (await secondResponse.json()) as ImportBody & { error: string };
    expect(secondBody.error).toBe("rows_invalid");
    expect(secondBody.importedCount).toBe(0);
    expect(secondBody.uploadRecordId).toBeNull();
    expect(secondBody.rows).toEqual([
      { line: 2, status: "error", errors: expect.any(Array) },
      { line: 3, status: "error", errors: expect.any(Array) },
    ]);
    expect(secondBody.rows.every((row) => row.errors.length > 0)).toBe(true);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a'")).toBe(firstClientCount);
  });

  it("allows a client name that exists only in another tenant", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", {
      csv: csvOf("Client B,Osaka,Osaka,Technology,10-49"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect(body.importedCount).toBe(1);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a' AND name='Client B'")).toBe(1);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-b' AND name='Client B'")).toBe(1);
  });

  it("returns bad request for an empty file, a bad header, or more than 1000 data rows", async () => {
    const cases: Array<{ label: string; csv: string; error: string }> = [
      { label: "empty csv", csv: "", error: "empty_file" },
      { label: "header with columns swapped", csv: "prefecture,name,municipality,industry,employee_band", error: "invalid_header" },
      { label: "header with an extra column", csv: `${clientHeader},extra`, error: "invalid_header" },
      { label: "header with a different capitalisation", csv: "Name,prefecture,municipality,industry,employee_band", error: "invalid_header" },
      { label: "1001 data rows", csv: manyRowsCsv(1001), error: "too_many_rows" },
    ];
    for (const testCase of cases) {
      const { db, database } = await seed();
      const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", { csv: testCase.csv, confirm: false });
      expect({ label: testCase.label, status: response.status, body: await response.json().catch(() => null) }).toEqual({
        label: testCase.label,
        status: 400,
        body: { error: testCase.error },
      });
      expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
    }
  });

  it("keeps imported clients in the caller's tenant", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", {
      csv: csvOf("Tenant A Client,Chiba,Katsuura,Service,1-9"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-a' AND name='Tenant A Client'")).toBe(1);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE tenant_id='tenant-b' AND name='Tenant A Client'")).toBe(0);
  });

  it("refuses a staff member without the client scope and writes nothing", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "staff@example.com"), "/api/clients/import", "POST", { csv: validCsv, confirm: true });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "forbidden" });
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients WHERE name IN ('New Client','Second Client')")).toBe(0);
  });

  it("returns not found when tenant authentication is off and unauthorized without a session", async () => {
    const { db, database } = await seed();
    const before = countOf(database, "SELECT COUNT(*) AS count FROM clients");
    const disabled = await request(db, await login(db, "owner@example.com"), "/api/clients/import", "POST", { csv: validCsv, confirm: true }, "false");
    expect(disabled.status).toBe(404);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients")).toBe(before);
    const anonymousResponse = await anonymous(db, "/api/clients/import", "POST", { csv: validCsv, confirm: true });
    expect(anonymousResponse.status).toBe(401);
    await expect(anonymousResponse.json()).resolves.toEqual({ error: "unauthorized" });
    expect(countOf(database, "SELECT COUNT(*) AS count FROM clients")).toBe(before);
  });
});
