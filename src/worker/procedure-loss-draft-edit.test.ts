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

const seedDatabase = () => {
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
  database
    .prepare(
      "INSERT INTO employees(id,client_id,display_name,hired_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run("employee-a", "client-a", "山田太郎", "2027-01-13", "正社員", 320000, 1, 1);
  database
    .prepare("INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("procedure-loss", "client-a", "employee-a", "social_insurance_loss", "drafted", "2026-12-31", now);
  database
    .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
    .run(
      "draft-loss",
      "procedure-loss",
      "shaho-loss-v1",
      JSON.stringify({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-12-31", lossDate: "2027-01-01" }),
      JSON.stringify({ errors: [] }),
      "drafted",
    );
  database
    .prepare("INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES (?,?,?,?,?)")
    .run("deadline-loss", "procedure-loss", "2027-01-06", null, "open");
  return { database, db: createD1Database(database) };
};

const tenantEnvironment = (db: D1LikeDatabase) =>
  ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;

describe("editing a resignation draft through the route", () => {
  it("stores the resignation date, recalculates the deadline from it, and keeps the hire date", async () => {
    const { database, db } = seedDatabase();
    const login = await app.request(
      "/api/auth/login",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password" }) },
      tenantEnvironment(db),
    );
    const cookie = login.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
    const response = await app.request(
      "/api/procedures/procedure-loss/draft",
      {
        method: "PUT",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ displayName: "山田太郎", applicableInsurance: "健康保険", leaveDate: "2026-09-30" }),
      },
      tenantEnvironment(db),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ deadlineOn: "2026-10-06" });

    const draft = database.prepare("SELECT payload_json,schema_version FROM application_drafts WHERE id=?").get("draft-loss") as {
      payload_json: string;
      schema_version: string;
    };
    expect(JSON.parse(draft.payload_json)).toMatchObject({ leaveDate: "2026-09-30", lossDate: "2026-10-01" });
    expect(draft.schema_version).toBe("shaho-loss-v1");
    expect(database.prepare("SELECT due_on FROM deadlines WHERE procedure_case_id=?").all("procedure-loss")).toEqual([{ due_on: "2026-10-06" }]);
    expect(database.prepare("SELECT hired_on FROM employees WHERE id=?").get("employee-a")).toEqual({ hired_on: "2027-01-13" });

    const detail = await app.request("/api/procedures/procedure-loss?clientId=client-a", { headers: { cookie } }, tenantEnvironment(db));
    expect(detail.status).toBe(200);
    expect(((await detail.json()) as { procedureCase: { eventDate: string } }).procedureCase.eventDate).toBe("2026-09-30");
  });
});
