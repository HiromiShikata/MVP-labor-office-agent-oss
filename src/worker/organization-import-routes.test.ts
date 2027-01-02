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
type ImportRow = { line: number; status: "ok" | "error"; errors: string[]; initialPassword?: string };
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
  insertUser.run("staff-b", "tenant-a", "other@example.com", hash, null, CREATED_AT);
  insertUser.run("owner-b", "tenant-b", "owner-b@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("admin", null, "admin@example.com", hash, "SuperAdmin", CREATED_AT);
  const insertClient = database.prepare(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
  );
  insertClient.run("client-a", "Client A", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  insertClient.run("client-b", "Client B", "Tokyo", "Chiyoda", "Retail", "1-9", CREATED_AT, "tenant-b");
  insertClient.run("client-c", "Client C", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  insertClient.run("client-t1", "Twin", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  insertClient.run("client-t2", "Twin", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("org-role", "tenant-a", "Organization", CREATED_AT);
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("org-role", "organization");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "org-role");
  const insertOrganization = database.prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)");
  insertOrganization.run("org-a", "tenant-a", "department", "Dept A", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-b", "tenant-a", "department", "Dept B", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-x", "tenant-b", "department", "Dept X", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-c", "tenant-a", "client", null, "client-c", CREATED_AT, CREATED_AT);
  database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("staff-a", "org-a");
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
const organizationCount = (database: Sqlite) => countOf(database, "SELECT COUNT(*) AS count FROM organizations");
const sortRows = (rows: ExpectedRow[]) => rows.map((row) => ({ line: row.line, status: row.status, errors: [...row.errors].sort() }));
const header = "kind,name";
const csvOf = (...dataRows: string[]) => [header, ...dataRows].join("\n");
const manyRowsCsv = (count: number) => csvOf(...Array.from({ length: count }, (_, index) => `department,Department ${index}`));

const validationCases: Array<{ label: string; dataRows: string[]; expected: ExpectedRow[] }> = [
  {
    label: "a valid department",
    dataRows: ["department,Sales"],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a 64 character department name",
    dataRows: [`department,${"n".repeat(64)}`],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a department name blank after trimming",
    dataRows: ["department,   "],
    expected: [{ line: 2, status: "error", errors: ["name_required"] }],
  },
  {
    label: "a department name of 65 characters",
    dataRows: [`department,${"n".repeat(65)}`],
    expected: [{ line: 2, status: "error", errors: ["name_too_long"] }],
  },
  {
    label: "a department name that already exists in the tenant",
    dataRows: ["department,Dept A"],
    expected: [{ line: 2, status: "error", errors: ["duplicate_department_name"] }],
  },
  {
    label: "a department name repeated from an earlier row, reported on the later row",
    dataRows: ["department,Sales", "department,Sales"],
    expected: [
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "error", errors: ["duplicate_department_name"] },
    ],
  },
  {
    label: "a kind that is neither department nor client",
    dataRows: ["team,Sales"],
    expected: [{ line: 2, status: "error", errors: ["invalid_kind"] }],
  },
  {
    label: "a client of the tenant that has no organization yet",
    dataRows: ["client,Client A"],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a client name that does not exist",
    dataRows: ["client,Nope"],
    expected: [{ line: 2, status: "error", errors: ["client_not_found"] }],
  },
  {
    label: "a client that belongs to another tenant",
    dataRows: ["client,Client B"],
    expected: [{ line: 2, status: "error", errors: ["client_not_found"] }],
  },
  {
    label: "a client name matching two clients of the tenant",
    dataRows: ["client,Twin"],
    expected: [{ line: 2, status: "error", errors: ["client_ambiguous"] }],
  },
  {
    label: "a client that already has an organization",
    dataRows: ["client,Client C"],
    expected: [{ line: 2, status: "error", errors: ["client_already_organized"] }],
  },
  {
    label: "a client repeated from an earlier row, reported on the later row",
    dataRows: ["client,Client A", "client,Client A"],
    expected: [
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "error", errors: ["duplicate_client_in_file"] },
    ],
  },
  {
    label: "a row with fewer fields than the header",
    dataRows: ["department"],
    expected: [{ line: 2, status: "error", errors: ["column_count_mismatch"] }],
  },
  {
    label: "physical line numbers count the header as line 1",
    dataRows: ["department,Sales", "department,", "client,Client A"],
    expected: [
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "error", errors: ["name_required"] },
      { line: 4, status: "ok", errors: [] },
    ],
  },
];

describe("organization import routes", { timeout: 120000 }, () => {
  it("validates every row with its physical line number and writes nothing when confirm is false", async () => {
    for (const testCase of validationCases) {
      const { db, database } = await seed();
      const before = organizationCount(database);
      const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
        csv: csvOf(...testCase.dataRows),
        confirm: false,
      });
      const body = (await response.json().catch(() => null)) as ImportBody | null;
      expect({
        label: testCase.label,
        status: response.status,
        body: {
          rows: body?.rows.map((row) => ({ line: row.line, status: row.status, errors: [...row.errors].sort() })),
          importedCount: body?.importedCount,
          uploadRecordId: body?.uploadRecordId,
        },
      }).toEqual({
        label: testCase.label,
        status: 200,
        body: { rows: sortRows(testCase.expected), importedCount: 0, uploadRecordId: null },
      });
      expect({ label: testCase.label, organizations: organizationCount(database) }).toEqual({
        label: testCase.label,
        organizations: before,
      });
    }
  });

  it("returns 400 for a bad header, an empty file, or more than 1000 data rows", async () => {
    const cases: Array<{ label: string; csv: string; error: string }> = [
      { label: "empty csv", csv: "", error: "empty_file" },
      { label: "header with columns swapped", csv: "name,kind", error: "invalid_header" },
      { label: "header with an extra column", csv: "kind,name,extra", error: "invalid_header" },
      { label: "header with a different capitalisation", csv: "Kind,Name", error: "invalid_header" },
      { label: "1001 data rows", csv: manyRowsCsv(1001), error: "too_many_rows" },
    ];
    for (const testCase of cases) {
      const { db } = await seed();
      const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
        csv: testCase.csv,
        confirm: false,
      });
      expect({ label: testCase.label, status: response.status, body: await response.json().catch(() => null) }).toEqual({
        label: testCase.label,
        status: 400,
        body: { error: testCase.error },
      });
    }
  });

  it("accepts exactly 1000 data rows", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
      csv: manyRowsCsv(1000),
      confirm: false,
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as ImportBody).rows).toHaveLength(1000);
  });

  it("creates every organization of an all-valid file without a password and records one upload and one audit event", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf("department,  Sales  ", "client,Client A"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect(body.importedCount).toBe(2);
    expect(body.uploadRecordId).toEqual(expect.any(String));
    expect(body.rows.map((row) => ({ line: row.line, status: row.status, errors: row.errors }))).toEqual([
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "ok", errors: [] },
    ]);
    for (const row of body.rows) expect(row).not.toHaveProperty("initialPassword");

    expect(rowsOf(database, "SELECT kind,name,client_id,tenant_id FROM organizations WHERE name='Sales' OR client_id='client-a' ORDER BY kind")).toEqual([
      { kind: "client", name: null, client_id: "client-a", tenant_id: "tenant-a" },
      { kind: "department", name: "Sales", client_id: null, tenant_id: "tenant-a" },
    ]);
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,kind,row_count,imported_count FROM upload_records")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", kind: "organizations", row_count: 2, imported_count: 2 },
    ]);
    expect(rowsOf(database, "SELECT id FROM upload_records")).toEqual([{ id: body.uploadRecordId }]);
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,action,status FROM audit_events WHERE target_path=?", "/api/organizations/import")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", action: "POST /api/organizations/import", status: 200 },
    ]);
  });

  it("returns 422 rows_invalid and writes nothing when any row has an error", async () => {
    const { db, database } = await seed();
    const before = organizationCount(database);
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf("department,Sales", "client,Nope"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    const body = (await response.json()) as ImportBody & { error: string };
    expect({
      error: body.error,
      rows: body.rows.map((row) => ({ line: row.line, status: row.status, errors: [...row.errors].sort() })),
      importedCount: body.importedCount,
      uploadRecordId: body.uploadRecordId,
    }).toEqual({
      error: "rows_invalid",
      rows: sortRows([
        { line: 2, status: "ok", errors: [] },
        { line: 3, status: "error", errors: ["client_not_found"] },
      ]),
      importedCount: 0,
      uploadRecordId: null,
    });
    expect(organizationCount(database)).toBe(before);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE name='Sales'")).toBe(0);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
  });

  it("reports the physical line of an invalid row after a quoted newline", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf('department,"Taro\nSan"', "department,"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    const body = (await response.json()) as ImportBody & { error: string };
    expect(body.error).toBe("rows_invalid");
    const invalidRow = body.rows.find((row) => row.status === "error");
    expect(invalidRow).toMatchObject({ line: 4, status: "error" });
    expect(invalidRow?.errors.length).toBeGreaterThan(0);
  });

  it("keeps the department name check to the caller's tenant and never touches another tenant's organizations", async () => {
    const { db, database } = await seed();
    const ownerA = await request(db, await login(db, "owner@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf("department,Dept X"),
      confirm: true,
    });
    expect(ownerA.status).toBe(200);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id='tenant-a' AND name='Dept X'")).toBe(1);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id='tenant-b' AND name='Dept X'")).toBe(1);

    const ownerB = await request(db, await login(db, "owner-b@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf("department,Dept A", "client,Client A"),
      confirm: true,
    });
    expect(ownerB.status).toBe(422);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id='tenant-b' AND name='Dept A'")).toBe(0);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id='tenant-a' AND name='Dept A'")).toBe(1);
  });

  it("lets a staff member who holds the organization scope import", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "staff@example.com"), "/api/organizations/import", "POST", {
      csv: csvOf("department,Field"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(countOf(database, "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id='tenant-a' AND name='Field'")).toBe(1);
  });

  it.each([
    ["the staff member with no organization scope", "other@example.com"],
    ["the SuperAdmin", "admin@example.com"],
  ])("refuses %s without the organization scope and writes nothing", async (_label, email) => {
    const { db, database } = await seed();
    const before = organizationCount(database);
    const response = await request(db, await login(db, email), "/api/organizations/import", "POST", {
      csv: csvOf("department,Sales"),
      confirm: true,
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "forbidden" });
    expect(organizationCount(database)).toBe(before);
  });

  it("returns not found when the tenant auth flag is off", async () => {
    const { db, database } = await seed();
    const before = organizationCount(database);
    const response = await request(
      db,
      await login(db, "owner@example.com"),
      "/api/organizations/import",
      "POST",
      { csv: csvOf("department,Sales"), confirm: true },
      "false",
    );
    expect(response.status).toBe(404);
    expect(organizationCount(database)).toBe(before);
  });

  it("returns unauthorized without a session and writes nothing", async () => {
    const { db, database } = await seed();
    const before = organizationCount(database);
    const response = await anonymous(db, "/api/organizations/import", "POST", { csv: csvOf("department,Sales"), confirm: true });
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
    expect(organizationCount(database)).toBe(before);
  });
});
