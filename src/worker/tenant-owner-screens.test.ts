import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Statement = { run(...values: unknown[]): unknown; get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[] };
type SqliteDatabase = { deserialize(image: Uint8Array): void; prepare(sql: string): Statement };

const now = "2026-12-27T00:00:00.000Z";
let db: unknown;
let cookie = "";

const createD1Database = (database: SqliteDatabase) => {
  const prepare = (sql: string) => {
    let values: unknown[] = [];
    const statement = {
      bind(...boundValues: unknown[]) {
        values = boundValues;
        return statement;
      },
      async first() {
        return database.prepare(sql).get(...values) ?? null;
      },
      async all() {
        return { results: database.prepare(sql).all(...values) };
      },
      async run() {
        return database.prepare(sql).run(...values);
      },
    };
    return statement;
  };
  return {
    prepare,
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      for (const statement of statements) await statement.run();
      return [];
    },
  };
};

const environment = () =>
  ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;
const get = (path: string) => app.request(path, { headers: { cookie } }, environment());

beforeAll(async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  const insert = (sql: string, ...rows: unknown[][]) => {
    for (const row of rows) database.prepare(sql).run(...row);
  };
  insert("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", ["tenant-a", "Tenant A", now], ["tenant-b", "Tenant B", now]);
  insert(
    "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?)",
    ["tenant-a", "cus_tenant_a", "sub_tenant_a", "active", now, "2027-01-27T00:00:00.000Z", 0, now],
    ["tenant-b", "cus_tenant_b", "sub_tenant_b", "active", now, "2027-01-27T00:00:00.000Z", 0, now],
  );
  insert(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,'p','m','i','e',?,?)",
    ["client-a", "Client A", now, "tenant-a"],
    ["client-a2", "Client A2", now, "tenant-a"],
    ["client-b", "Client B", now, "tenant-b"],
  );
  insert("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", [
    "owner-a",
    "tenant-a",
    "owner@example.com",
    passwordHash,
    "Owner",
    now,
  ]);
  insert("INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)", [
    "evidence-1",
    "law",
    "Law 1",
    "article 1",
    "https://example.com/law",
    "v1",
    null,
    null,
    now,
    "Evidence body text",
  ]);
  insert("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)", [
    "consultation-a",
    "client-a",
    "Question",
    "needs_review",
    now,
    now,
    "answer",
    "[]",
  ]);
  insert("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)", [
    "answer-a",
    "consultation-a",
    "Answer body",
    0.9,
    "answer",
    null,
    now,
  ]);
  insert(
    "INSERT INTO agent_runs(id,consultation_id,procedure_case_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
    ["run-a", "consultation-a", null, "answer", "model", "hash", JSON.stringify(["evidence-1"]), 0.9, "answer", now],
  );
  for (const [id, clientId, kind, offset] of [
    ["procedure-late", "client-a", "social_insurance_acquisition", "+30 day"],
    ["procedure-soon", "client-a", "social_insurance_loss", "+5 day"],
    ["procedure-overdue", "client-a2", "social_insurance_acquisition", "-3 day"],
    ["procedure-middle", "client-a2", "social_insurance_loss", "+12 day"],
    ["procedure-next", "client-a2", "social_insurance_acquisition", "+2 day"],
    ["procedure-other-tenant", "client-b", "social_insurance_acquisition", "+1 day"],
  ]) {
    insert("INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES (?,?,?,?,?)", [id, clientId, kind, "drafted", now]);
    insert("INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES (?,?,date('now',?),?,?)", [
      `${id}-deadline`,
      id,
      offset,
      null,
      "open",
    ]);
  }
  insert("INSERT INTO grant_courses(id,course_name,source_url) VALUES (?,?,?)", ["course-1", "Course 1", "https://example.com/course-1"]);
  for (const clientId of ["client-a", "client-a2", "client-b"]) {
    insert(
      "INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES (?,?,?,?,?,?,?)",
      [`candidate-${clientId}`, clientId, "course-1", 1, 2, JSON.stringify(["fact"]), now],
    );
  }
  db = createD1Database(database);
  const login = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: "owner@example.com", password: "password" }) },
    environment(),
  );
  cookie = login.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
});

describe("tenant Owner screen APIs", () => {
  it("reports the Owner role from /api/me", async () => {
    expect(await (await get("/api/me")).json()).toMatchObject({ role: "Owner" });
  });

  it("returns the needs_review answer with confidence and the evidence body in each citation", async () => {
    const response = await get("/api/consultations/consultation-a?clientId=client-a");
    expect(response.status).toBe(200);
    const { consultation } = (await response.json()) as { consultation: { answer: unknown } };
    expect(consultation.answer).toMatchObject({
      body: "Answer body",
      confidence: 0.9,
      citations: [{ title: "Law 1", locator: "article 1", sourceUrl: "https://example.com/law", body: "Evidence body text" }],
    });
  });

  it.each([
    ["", ["procedure-overdue", "procedure-next", "procedure-soon", "procedure-middle", "procedure-late"]],
    ["?kind=social_insurance_acquisition", ["procedure-overdue", "procedure-next", "procedure-late"]],
    ["?dueWithin=7", ["procedure-next", "procedure-soon"]],
    ["?dueWithin=overdue", ["procedure-overdue"]],
    ["?kind=social_insurance_loss&dueWithin=7", ["procedure-soon"]],
  ])("lists procedures of all viewable clients by due date for query '%s'", async (query, expected) => {
    const response = await get(`/api/procedures${query}`);
    expect(response.status).toBe(200);
    const { procedures } = (await response.json()) as { procedures: Array<{ id: string }> };
    expect(procedures.map((procedure) => procedure.id)).toEqual(expected);
  });

  it("returns grant candidates of viewable clients with clientName", async () => {
    const response = await get("/api/grant-candidates");
    expect(response.status).toBe(200);
    const { candidates } = (await response.json()) as { candidates: Array<{ clientId: string; clientName?: string }> };
    expect(candidates.map(({ clientId, clientName }) => [clientId, clientName]).sort()).toEqual([
      ["client-a", "Client A"],
      ["client-a2", "Client A2"],
    ]);
  });
});
