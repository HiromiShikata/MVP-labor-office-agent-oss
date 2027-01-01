import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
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

const now = "2026-12-27T00:00:00.000Z";
const clientBasicHeader = `Basic ${btoa("client:client-secret")}`;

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

const seedDatabase = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)").run("tenant-a", "Tenant A", now);
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "千葉県", "勝浦市", "食品", "1-10", now, "tenant-a");
  database.prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)").run("client-a", "v3", "office", now);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now);
  database.prepare("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?)").run("employee-a", "client-a", "Employee A");
  database
    .prepare("INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("procedure-a", "client-a", "employee-a", "social_insurance_loss", "drafted", "2026-12-31", now);
  database
    .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
    .run("draft-a", "procedure-a", "shaho-acquisition-v1", "{}", JSON.stringify({ errors: [] }), "drafted");
  database
    .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
    .run("consultation-a", "client-a", "Question", "needs_review", now, now, "needs_review", "[]");
  database
    .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("answer-a", "consultation-a", "社労士が記載した回答です。", 0.9, "needs_review", null, now);
  return { database, db: createD1Database(database) };
};

const tenantEnvironment = (db: D1LikeDatabase) =>
  ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;

const legacyClientEnvironment = (db: D1LikeDatabase) =>
  ({
    DB: db,
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
    CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-a" }]),
  }) as never;

const loginCookie = async (db: D1LikeDatabase) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password" }) },
    tenantEnvironment(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

describe("approval records the signed-in staff member", () => {
  it("bulk approval of a procedure draft stores the signed-in user id and the approval time", async () => {
    const { database, db } = await seedDatabase();
    const cookie = await loginCookie(db);
    const response = await app.request(
      "/api/procedures/bulk-approve",
      {
        method: "POST",
        headers: { cookie, "content-type": "application/json", "X-Client-Id": "client-a" },
        body: JSON.stringify({ procedureCaseIds: ["procedure-a"] }),
      },
      tenantEnvironment(db),
    );
    expect(response.status).toBe(200);
    const draft = database.prepare("SELECT status,approved_by,approved_at FROM application_drafts WHERE id=?").get("draft-a") as {
      status: string;
      approved_by: string | null;
      approved_at: string | null;
    };
    expect(draft).toMatchObject({ status: "approved", approved_by: "owner-a" });
    expect(draft.approved_at).not.toBeNull();
  });

  it("approving a consultation answer stores the signed-in user id", async () => {
    const { database, db } = await seedDatabase();
    const cookie = await loginCookie(db);
    const response = await app.request(
      "/api/consultations/consultation-a/approve?clientId=client-a",
      { method: "POST", headers: { cookie } },
      tenantEnvironment(db),
    );
    expect(response.status).toBe(200);
    const answer = database.prepare("SELECT approved_by FROM answers WHERE consultation_id=?").get("consultation-a") as { approved_by: string | null };
    expect(answer.approved_by).toBe("owner-a");
  });

  it("a client contact response for an approved answer does not contain the staff member's id", async () => {
    const { database, db } = await seedDatabase();
    database.prepare("UPDATE consultations SET status='replied' WHERE id=?").run("consultation-a");
    database.prepare("UPDATE answers SET approved_by=? WHERE consultation_id=?").run("owner-a", "consultation-a");
    const response = await app.request(
      "/api/consultations/consultation-a?clientId=client-a",
      { headers: { authorization: clientBasicHeader } },
      legacyClientEnvironment(db),
    );
    expect(response.status).toBe(200);
    const text = await response.text();
    expect(JSON.parse(text)).toHaveProperty("consultation");
    expect(text).toContain("社労士が記載した回答です。");
    expect(text).not.toContain("owner-a");
  });
});
