import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../../migrated-database-template";
import app from "../index";

type SqliteDatabase = {
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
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

const environment = (db: D1LikeDatabase) =>
  ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;
const officeEnvironmentWithoutTenantAuth = (db: D1LikeDatabase) =>
  ({ DB: db, TENANT_AUTH_ENABLED: "false", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;

const seedDatabase = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  database
    .prepare(
      "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)",
    )
    .run(
      "tenant-a",
      "cus_tenant_a",
      "sub_tenant_a",
      "active",
      now,
      "2027-01-27T00:00:00.000Z",
      0,
      now,
      "tenant-b",
      "cus_tenant_b",
      "sub_tenant_b",
      "active",
      now,
      "2027-01-27T00:00:00.000Z",
      0,
      now,
    );
  database
    .prepare(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)",
    )
    .run(
      "client-a",
      "テスト用取引先B",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-a2",
      "テスト用取引先A",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-b",
      "テスト用取引先C",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-b",
    );
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("staff-a", "tenant-a", "staff@example.com", passwordHash, null, now);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now);
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("staff-role", "tenant-a", "Staff", now);
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("staff-role", "grant");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "staff-role");
  database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("staff-a", "client-a");
  database.prepare("INSERT INTO grant_courses(id,course_name,source_url) VALUES (?,?,?)").run("course-1", "Course 1", "https://example.com/course-1");
  database
    .prepare("INSERT INTO grant_course_requirements(course_id,requirement_text,confirmable_by) VALUES (?,?,?)")
    .run("course-1", "Employee record", "employee_records");
  database
    .prepare(
      "INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?)",
    )
    .run(
      "candidate-a",
      "client-a",
      "course-1",
      1,
      0,
      "[]",
      now,
      "candidate-a2",
      "client-a2",
      "course-1",
      1,
      0,
      "[]",
      now,
      "candidate-b",
      "client-b",
      "course-1",
      1,
      0,
      "[]",
      now,
    );
  return { db: createD1Database(database) };
};

const loginCookie = async (db: D1LikeDatabase, email = "staff@example.com") => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    environment(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

describe("grant routes", () => {
  it.each([
    { name: "tenant authentication on", environment: environment, email: "owner@example.com", expected: ["テスト用取引先A", "テスト用取引先B"] },
    {
      name: "tenant authentication off",
      environment: officeEnvironmentWithoutTenantAuth,
      email: undefined,
      expected: ["テスト用取引先A", "テスト用取引先B", "テスト用取引先C"],
    },
  ])("orders viewable grant candidates by client name with $name", async ({ environment: makeEnvironment, email, expected }) => {
    const { db } = await seedDatabase();
    const cookie = email ? await loginCookie(db, email) : "";
    const response = await app.request(
      "/api/grant-candidates",
      { headers: cookie ? { cookie } : { authorization: `Basic ${btoa("office:secret")}` } },
      makeEnvironment(db),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { candidates: Array<{ clientName?: string }> };
    expect(body.candidates.map((candidate) => candidate.clientName)).toEqual(expected);
  });

  it("lists candidates for every client for the office when tenant authentication is off", async () => {
    const { db } = await seedDatabase();
    const response = await app.request(
      "/api/grant-candidates",
      { headers: { authorization: `Basic ${btoa("office:secret")}` } },
      officeEnvironmentWithoutTenantAuth(db),
    );
    expect(response.status).toBe(200);
    const body = (await response.json()) as { candidates: Array<Record<string, unknown>> };
    expect(body.candidates).toHaveLength(3);
    expect(body.candidates.map((candidate) => candidate.clientId)).toEqual(["client-a2", "client-a", "client-b"]);
    expect(body.candidates[0]).toEqual(
      expect.objectContaining({
        id: "candidate-a2",
        clientId: "client-a2",
        clientName: "テスト用取引先A",
        courseName: "Course 1",
        notice: "受給可否は社労士が確認します",
      }),
    );
  });

  it.each([
    { name: "AC1", path: "/api/grant-candidates", expectedStatus: 200, expectedClientIds: ["client-a"] },
    { name: "AC2", path: "/api/grant-candidates?clientId=client-a", expectedStatus: 200, expectedClientIds: ["client-a"] },
    { name: "AC3", path: "/api/grant-candidates?clientId=client-a2", expectedStatus: 403, expectedClientIds: [] },
    { name: "AC5", path: "/api/grant-candidates", expectedStatus: 401, expectedClientIds: [] },
  ])("$name enforces candidate client scope", async (testCase) => {
    const { db } = await seedDatabase();
    const cookie = testCase.name === "AC5" ? "" : await loginCookie(db);
    const response = await app.request(testCase.path, { headers: cookie ? { cookie } : {} }, environment(db));
    expect(response.status).toBe(testCase.expectedStatus);
    const body = (await response.json()) as { candidates?: Array<{ clientId: string }> };
    expect(body.candidates?.map((candidate) => candidate.clientId) ?? []).toEqual(testCase.expectedClientIds);
    expect(body.candidates?.some((candidate) => candidate.clientId === "client-a2")).not.toBe(true);
    expect(body.candidates?.some((candidate) => candidate.clientId === "client-b")).not.toBe(true);
  });
});
