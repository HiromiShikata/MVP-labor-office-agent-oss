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
  insertUser.run("role-manager-a", "tenant-a", "role-manager@example.com", hash, null, CREATED_AT);
  insertUser.run("owner-b", "tenant-b", "owner-b@example.com", hash, "Owner", CREATED_AT);
  insertUser.run("admin", null, "admin@example.com", hash, "SuperAdmin", CREATED_AT);
  const insertClient = database.prepare(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
  );
  insertClient.run("client-a", "Client A", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  insertClient.run("client-b", "Client B", "Tokyo", "Chiyoda", "Retail", "1-9", CREATED_AT, "tenant-b");
  insertClient.run("client-c", "Client C", "Chiba", "Katsuura", "Service", "1-9", CREATED_AT, "tenant-a");
  database
    .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?),(?,?,?,?)")
    .run("counsellor-a", "tenant-a", "Counsellor", CREATED_AT, "remote-b", "tenant-b", "Remote", CREATED_AT);
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("org-role", "tenant-a", "Organization", CREATED_AT);
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-manager", "tenant-a", "Role Manager", CREATED_AT);
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("org-role", "organization");
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("role-manager", "user-and-role");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "org-role");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("role-manager-a", "role-manager");
  const insertOrganization = database.prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)");
  insertOrganization.run("org-a", "tenant-a", "department", "Dept A", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-b", "tenant-a", "department", "Dept B", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-x", "tenant-b", "department", "Dept X", null, CREATED_AT, CREATED_AT);
  insertOrganization.run("org-c", "tenant-a", "client", null, "client-c", CREATED_AT, CREATED_AT);
  database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("staff-a", "org-a");
  return { database, db: makeD1(database) };
};
const postLogin = (db: D1, email: string, password: string) =>
  app.fetch(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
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
const login = async (db: D1, email: string) => {
  const response = await postLogin(db, email, "password");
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
const userCount = (database: Sqlite) => countOf(database, "SELECT COUNT(*) AS count FROM users");
const userByEmail = (database: Sqlite, email: string) =>
  database.prepare("SELECT id,tenant_id,name,password_hash FROM users WHERE email=?").get(email) as
    | { id: string; tenant_id: string; name: string; password_hash: string }
    | undefined;
const sortRows = (rows: ExpectedRow[]) => rows.map((row) => ({ line: row.line, status: row.status, errors: [...row.errors].sort() }));
const header = "name,email,role,organization";
const csvOf = (...dataRows: string[]) => [header, ...dataRows].join("\n");
const manyRowsCsv = (count: number) => csvOf(...Array.from({ length: count }, (_, index) => `User ${index},user${index}@example.com,Counsellor,`));

const validationCases: Array<{ label: string; dataRows: string[]; expected: ExpectedRow[] }> = [
  {
    label: "a complete valid row",
    dataRows: ["Taro Yamada,taro@example.com,Counsellor,Dept A"],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a 64 character name with an empty organization",
    dataRows: [`${"n".repeat(64)},taro@example.com,Counsellor,`],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a quoted name containing a comma",
    dataRows: ['"Yamada, Taro",taro@example.com,Counsellor,Dept A'],
    expected: [{ line: 2, status: "ok", errors: [] }],
  },
  {
    label: "a name that is blank after trimming",
    dataRows: ["   ,taro@example.com,Counsellor,"],
    expected: [{ line: 2, status: "error", errors: ["name_required"] }],
  },
  {
    label: "a name of 65 characters",
    dataRows: [`${"n".repeat(65)},taro@example.com,Counsellor,`],
    expected: [{ line: 2, status: "error", errors: ["name_too_long"] }],
  },
  {
    label: "a malformed email",
    dataRows: ["Taro,not-an-email,Counsellor,"],
    expected: [{ line: 2, status: "error", errors: ["invalid_email"] }],
  },
  {
    label: "an email used by a user of the same tenant",
    dataRows: ["Taro,owner@example.com,Counsellor,"],
    expected: [{ line: 2, status: "error", errors: ["email_taken"] }],
  },
  {
    label: "an email used by a user of another tenant",
    dataRows: ["Taro,owner-b@example.com,Counsellor,"],
    expected: [{ line: 2, status: "error", errors: ["email_taken"] }],
  },
  {
    label: "a role name that does not exist",
    dataRows: ["Taro,taro@example.com,Nope,"],
    expected: [{ line: 2, status: "error", errors: ["role_not_found"] }],
  },
  {
    label: "a role that exists only in another tenant",
    dataRows: ["Taro,taro@example.com,Remote,"],
    expected: [{ line: 2, status: "error", errors: ["role_not_found"] }],
  },
  {
    label: "an organization that does not exist",
    dataRows: ["Taro,taro@example.com,Counsellor,Nope"],
    expected: [{ line: 2, status: "error", errors: ["organization_not_found"] }],
  },
  {
    label: "an organization that belongs to another tenant",
    dataRows: ["Taro,taro@example.com,Counsellor,Dept X"],
    expected: [{ line: 2, status: "error", errors: ["organization_not_found"] }],
  },
  {
    label: "a client organization, which is not a department",
    dataRows: ["Taro,taro@example.com,Counsellor,Client C"],
    expected: [{ line: 2, status: "error", errors: ["organization_not_found"] }],
  },
  {
    label: "a row with fewer fields than the header",
    dataRows: ["Taro,taro@example.com,Counsellor"],
    expected: [{ line: 2, status: "error", errors: ["column_count_mismatch"] }],
  },
  {
    label: "a row with more fields than the header",
    dataRows: ["Taro,taro@example.com,Counsellor,Dept A,extra"],
    expected: [{ line: 2, status: "error", errors: ["column_count_mismatch"] }],
  },
  {
    label: "an email repeated from an earlier row, reported on the later row",
    dataRows: ["Taro,dup@example.com,Counsellor,", "Hanako,dup@example.com,Counsellor,"],
    expected: [
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "error", errors: ["duplicate_email_in_file"] },
    ],
  },
  {
    label: "several errors on one row, each listed",
    dataRows: ["   ,not-an-email,Nope,Nope"],
    expected: [{ line: 2, status: "error", errors: ["invalid_email", "name_required", "organization_not_found", "role_not_found"] }],
  },
  {
    label: "physical line numbers count the header as line 1",
    dataRows: ["Taro,taro@example.com,Counsellor,", "Bad,not-an-email,Counsellor,", "Hanako,hanako@example.com,Counsellor,"],
    expected: [
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "error", errors: ["invalid_email"] },
      { line: 4, status: "ok", errors: [] },
    ],
  },
];

describe("user import routes", { timeout: 120000 }, () => {
  it("validates every row with its physical line number and writes nothing when confirm is false", async () => {
    for (const testCase of validationCases) {
      const { db, database } = await seed();
      const before = userCount(database);
      const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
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
      expect({ label: testCase.label, users: userCount(database) }).toEqual({ label: testCase.label, users: before });
    }
  });

  it("returns 400 for a bad header, an empty file, or more than 1000 data rows", async () => {
    const cases: Array<{ label: string; csv: string; error: string }> = [
      { label: "empty csv", csv: "", error: "empty_file" },
      { label: "header missing the organization column", csv: "name,email,role", error: "invalid_header" },
      { label: "header with a different capitalisation", csv: "Name,Email,Role,Organization", error: "invalid_header" },
      { label: "header columns out of order", csv: "email,name,role,organization", error: "invalid_header" },
      { label: "1001 data rows", csv: manyRowsCsv(1001), error: "too_many_rows" },
    ];
    for (const testCase of cases) {
      const { db } = await seed();
      const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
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
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: manyRowsCsv(1000),
      confirm: false,
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as ImportBody).rows).toHaveLength(1000);
  });

  it("accepts CRLF line endings and a trailing newline", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: `${header}\r\nTaro,taro@example.com,Counsellor,Dept A\r\n`,
      confirm: false,
    });
    expect(response.status).toBe(200);
    expect(((await response.json()) as ImportBody).rows.map((row) => row.line)).toEqual([2]);
  });

  it("creates every user of an all-valid file in the caller's tenant with its role, membership and a hashed initial password", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf(
        "  Taro Yamada  ,taro@example.com,Counsellor,Dept A",
        "Hanako Sato,hanako@example.com,Counsellor,",
        "Ichiro Suzuki,ichiro@example.com,Counsellor,Dept B",
      ),
      confirm: true,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect(body.importedCount).toBe(3);
    expect(body.uploadRecordId).toEqual(expect.any(String));
    expect(body.rows.map((row) => ({ line: row.line, status: row.status, errors: row.errors }))).toEqual([
      { line: 2, status: "ok", errors: [] },
      { line: 3, status: "ok", errors: [] },
      { line: 4, status: "ok", errors: [] },
    ]);
    const initialPasswords = body.rows.map((row) => row.initialPassword);
    for (const password of initialPasswords) expect(password).toEqual(expect.any(String));
    expect(new Set(initialPasswords).size).toBe(3);

    const taro = userByEmail(database, "taro@example.com");
    expect(taro).toMatchObject({ tenant_id: "tenant-a", name: "Taro Yamada" });
    expect(rowsOf(database, "SELECT r.name AS name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=?", taro?.id)).toEqual([
      { name: "Counsellor" },
    ]);
    expect(
      rowsOf(database, "SELECT o.name AS name FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=?", taro?.id),
    ).toEqual([{ name: "Dept A" }]);
    const hanako = userByEmail(database, "hanako@example.com");
    expect(hanako).toMatchObject({ tenant_id: "tenant-a" });
    expect(
      rowsOf(database, "SELECT o.name AS name FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=?", hanako?.id),
    ).toEqual([]);
    const ichiro = userByEmail(database, "ichiro@example.com");
    expect(
      rowsOf(database, "SELECT o.name AS name FROM organization_memberships m JOIN organizations o ON o.id=m.organization_id WHERE m.user_id=?", ichiro?.id),
    ).toEqual([{ name: "Dept B" }]);

    expect(taro?.password_hash).not.toBe(initialPasswords[0]);
    expect((await postLogin(db, "taro@example.com", String(initialPasswords[0]))).status).toBe(200);
    const storedText = rowsOf<{ name: string }>(database, "SELECT name FROM sqlite_master WHERE type='table'")
      .map(({ name }) => JSON.stringify(rowsOf(database, `SELECT * FROM "${name}"`)))
      .join("\n");
    for (const password of initialPasswords) expect(storedText).not.toContain(String(password));
  });

  it("writes one upload record for a successful confirm and links it to the response", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Taro,taro@example.com,Counsellor,", "Hanako,hanako@example.com,Counsellor,", "Ichiro,ichiro@example.com,Counsellor,"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    const body = (await response.json()) as ImportBody;
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,kind,row_count,imported_count FROM upload_records")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", kind: "users", row_count: 3, imported_count: 3 },
    ]);
    expect(rowsOf(database, "SELECT id FROM upload_records")).toEqual([{ id: body.uploadRecordId }]);
  });

  it("records one tenant audit event for a successful import", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Taro,taro@example.com,Counsellor,"),
      confirm: true,
    });
    expect(response.status).toBe(200);
    expect(rowsOf(database, "SELECT tenant_id,actor_user_id,action,status FROM audit_events WHERE target_path=?", "/api/users/import")).toEqual([
      { tenant_id: "tenant-a", actor_user_id: "owner-a", action: "POST /api/users/import", status: 200 },
    ]);
  });

  it("returns 422 rows_invalid and writes nothing when any row has an error", async () => {
    const { db, database } = await seed();
    const before = userCount(database);
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Taro Yamada,taro@example.com,Counsellor,Dept A", "Bad Row,not-an-email,Counsellor,"),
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
        { line: 3, status: "error", errors: ["invalid_email"] },
      ]),
      importedCount: 0,
      uploadRecordId: null,
    });
    expect(userCount(database)).toBe(before);
    expect(userByEmail(database, "taro@example.com")).toBeUndefined();
    expect(countOf(database, "SELECT COUNT(*) AS count FROM upload_records")).toBe(0);
  });

  it("reports the physical line of an invalid row after a quoted newline", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf('"Taro\nSan",taro@example.com,Counsellor,Dept A', "Hanako,hanako@example.com,Unknown,Dept A"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    const body = (await response.json()) as ImportBody & { error: string };
    expect(body.error).toBe("rows_invalid");
    const invalidRow = body.rows.find((row) => row.status === "error");
    expect(invalidRow).toMatchObject({ line: 4, status: "error" });
    expect(invalidRow?.errors.length).toBeGreaterThan(0);
  });

  it("never creates a user in another tenant, even when the CSV names that tenant's role", async () => {
    const { db, database } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Taro,taro@example.com,Remote,"),
      confirm: true,
    });
    expect(response.status).toBe(422);
    expect(((await response.json()) as ImportBody & { error: string }).rows[0]?.errors).toEqual(["role_not_found"]);
    expect(userByEmail(database, "taro@example.com")).toBeUndefined();

    const ownerB = await request(db, await login(db, "owner-b@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Hanako,hanako@example.com,Counsellor,"),
      confirm: true,
    });
    expect(ownerB.status).toBe(422);
    expect(userByEmail(database, "hanako@example.com")).toBeUndefined();

    const tenantBImport = await request(db, await login(db, "owner-b@example.com"), "/api/users/import", "POST", {
      csv: csvOf("Ichiro,ichiro@example.com,Remote,"),
      confirm: true,
    });
    expect(tenantBImport.status).toBe(200);
    expect(userByEmail(database, "ichiro@example.com")).toMatchObject({ tenant_id: "tenant-b" });
  });

  it.each([
    {
      label: "rejects a role with a scope the caller does not hold",
      callerEmail: "role-manager@example.com",
      role: "Organization",
      confirm: true,
      expectedStatus: 422,
      expectedRowStatus: "error",
      expectedError: "rows_invalid",
    },
    {
      label: "reports a role with a scope the caller does not hold without confirming",
      callerEmail: "role-manager@example.com",
      role: "Organization",
      confirm: false,
      expectedStatus: 200,
      expectedRowStatus: "error",
    },
    {
      label: "assigns a role whose scopes the caller holds",
      callerEmail: "owner@example.com",
      role: "Counsellor",
      confirm: true,
      expectedStatus: 200,
      expectedRowStatus: "ok",
    },
  ])("$label", async ({ callerEmail, role, confirm, expectedStatus, expectedRowStatus, expectedError }) => {
    const { db, database } = await seed();
    const importedEmail = "taro@example.com";
    const before = userCount(database);
    const response = await request(db, await login(db, callerEmail), "/api/users/import", "POST", {
      csv: csvOf(`Taro,${importedEmail},${role},`),
      confirm,
    });
    const body = (await response.json()) as ImportBody & { error?: string };
    const row = body.rows[0];
    expect(response.status).toBe(expectedStatus);
    if (expectedError) expect(body.error).toBe(expectedError);
    expect(row).toMatchObject({ line: 2, status: expectedRowStatus });
    if (expectedError || !confirm) expect(row?.errors.length).toBeGreaterThan(0);
    expect(body.importedCount).toBe(confirm && !expectedError ? 1 : 0);
    expect(userCount(database)).toBe(confirm && !expectedError ? before + 1 : before);
    if (confirm && !expectedError) {
      const importedUser = userByEmail(database, importedEmail);
      expect(rowsOf(database, "SELECT r.name AS name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=?", importedUser?.id)).toEqual([
        { name: role },
      ]);
    } else {
      expect(userByEmail(database, importedEmail)).toBeUndefined();
    }
  });

  it.each([
    ["the staff member who has only the organization scope", "staff@example.com", "forbidden"],
    ["the staff member with no role", "other@example.com", "forbidden"],
    ["the SuperAdmin", "admin@example.com", "tenant_required"],
  ])("refuses %s without the user-and-role scope and writes nothing", async (_label, email, expectedError) => {
    const { db, database } = await seed();
    const before = userCount(database);
    const response = await request(db, await login(db, email), "/api/users/import", "POST", {
      csv: csvOf("Taro,taro@example.com,Counsellor,"),
      confirm: true,
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: expectedError });
    expect(userCount(database)).toBe(before);
  });

  it("returns not found when the tenant auth flag is off", async () => {
    const { db, database } = await seed();
    const before = userCount(database);
    const response = await request(
      db,
      await login(db, "owner@example.com"),
      "/api/users/import",
      "POST",
      { csv: csvOf("Taro,taro@example.com,Counsellor,"), confirm: true },
      "false",
    );
    expect(response.status).toBe(404);
    expect(userCount(database)).toBe(before);
  });

  it("returns unauthorized without a session and writes nothing", async () => {
    const { db, database } = await seed();
    const before = userCount(database);
    const response = await anonymous(db, "/api/users/import", "POST", { csv: csvOf("Taro,taro@example.com,Counsellor,"), confirm: true });
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
    expect(userCount(database)).toBe(before);
  });
});
