import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it, vi } from "vitest";
import { WORKERS_AI_CONSULTATION_MODEL } from "../domain/ai/workers-ai-consultation-model";
import { isClientCompanyUserRouteAllowed } from "../domain/user/client-company-user-routes";
import { migratedTemplate } from "../migrated-database-template";

const modelEvaluationRecord = vi.hoisted(() => ({}) as Record<string, "passed" | "failed">);
vi.mock("../domain/ai/model-evaluation-record", async () => {
  const actual = await vi.importActual<typeof import("../domain/ai/model-evaluation-record")>("../domain/ai/model-evaluation-record");
  return { ...actual, MODEL_EVALUATION_RECORD: modelEvaluationRecord };
});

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
type Refusal = { route: string; status: number; error?: string };

const now = "2026-12-27T00:00:00.000Z";
const env = (db: D1LikeDatabase) =>
  ({
    DB: db,
    TENANT_AUTH_ENABLED: "true",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    AI: {
      async run() {
        return {};
      },
    },
  }) as never;
const joinEmployee = {
  displayName: "Employee",
  hiredOn: "2026-04-01",
  employmentType: "正社員",
  monthlyPayYen: 320000,
  address: "address",
  prefecture: "千葉県",
  municipality: "千葉市",
  ageYears: 40,
  applicableInsurance: "健康・雇用",
};

const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  const insertClient = database.prepare(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
  );
  insertClient.run("client-c1", "Client C1", "Chiba", "Katsuura", "Service", "1-9", now, "tenant-a");
  insertClient.run("client-c2", "Client C2", "Tokyo", "Chiyoda", "Retail", "1-9", now, "tenant-a");
  insertClient.run("client-b", "Client B", "Osaka", "Kita", "Retail", "1-9", now, "tenant-b");
  const insertOrganization = database.prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)");
  insertOrganization.run("org-c1", "tenant-a", "client", null, "client-c1", now, now);
  insertOrganization.run("org-c2", "tenant-a", "client", null, "client-c2", now, now);
  insertOrganization.run("org-b", "tenant-b", "client", null, "client-b", now, now);
  insertOrganization.run("org-dept", "tenant-a", "department", "Department A", null, now, now);
  const insertUser = database.prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)");
  insertUser.run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now);
  insertUser.run("owner-in-client", "tenant-a", "owner-in-client@example.com", passwordHash, "Owner", now);
  insertUser.run("client-user", "tenant-a", "client-user@example.com", passwordHash, null, now);
  insertUser.run("department-user", "tenant-a", "department-user@example.com", passwordHash, null, now);
  insertUser.run("no-membership-user", "tenant-a", "no-membership-user@example.com", passwordHash, null, now);
  const insertMembership = database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)");
  insertMembership.run("owner-in-client", "org-c1");
  insertMembership.run("client-user", "org-c1");
  insertMembership.run("department-user", "org-dept");
  const insertConsultation = database.prepare(
    "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)",
  );
  insertConsultation.run("consultation-c1", "client-c1", "Subject C1", "open", now, now, null, null);
  insertConsultation.run("consultation-c2", "client-c2", "Subject C2", "open", now, now, null, null);
  insertConsultation.run("consultation-b", "client-b", "Subject B", "open", now, now, null, null);
  database.prepare("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?)").run("employee-c1", "client-c1", "Employee C1");
  for (const [id, clientId] of [
    ["procedure-c1", "client-c1"],
    ["procedure-c2", "client-c2"],
    ["procedure-b", "client-b"],
  ]) {
    database.prepare("INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES (?,?,?,?,?)").run(id, clientId, "acquisition", "drafted", now);
    database
      .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
      .run(`${id}-draft`, id, "shaho-acquisition-v1", "{}", JSON.stringify({ errors: [] }), "drafted");
  }
  const db = {
    prepare(sql: string) {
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
          const result = database.prepare(sql).run(...values) as { changes: number | bigint };
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
      return statement;
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      for (const statement of statements) await statement.run();
      return [];
    },
  } as D1LikeDatabase;
  const notice = (await (await app.request("/api/notice", {}, { TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" } as never)).json()) as {
    noticeVersion: string;
  };
  database
    .prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)")
    .run("client-c1", notice.noticeVersion, "owner-a", now);
  return { db, database };
};

const loginResponse = (db: D1LikeDatabase, email: string) =>
  app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    env(db),
  );
const loginCookie = async (db: D1LikeDatabase, email: string) => {
  const response = await loginResponse(db, email);
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const request = (db: D1LikeDatabase, cookie: string, method: string, path: string, body?: unknown) =>
  app.request(path, { method, headers: { cookie, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) }, env(db));
const refusalOf = async (method: string, path: string, response: Response): Promise<Refusal> => {
  const text = await response.clone().text();
  let error: string | undefined;
  try {
    error = (JSON.parse(text) as { error?: string }).error;
  } catch {
    error = undefined;
  }
  return { route: `${method} ${path}`, status: response.status, error };
};
const idsOf = (items: unknown, key: string) => (items as Array<Record<string, string>>).map((item) => item[key]);
const insertEmployee = (database: SqliteDatabase, id: string, clientId: string, displayName: string) =>
  database
    .prepare(
      "INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES (?,?,?,?,?,?,?,?,?)",
    )
    .run(id, clientId, displayName, "2026-04-01", "2026-12-01", "正社員", 320000, 1, 1);

const clientUserEmail = "client-user@example.com";
const clientCompanyForbidden = (clientId: string) => [
  { method: "GET", path: `/api/consultations?clientId=${clientId}`, body: undefined },
  { method: "POST", path: "/api/consultations", body: { clientId, subject: "Subject", body: "Body" } },
  { method: "POST", path: "/api/employee-events", body: { clientId, kind: "join", employee: joinEmployee } },
  { method: "POST", path: "/api/consents", body: { clientId, noticeVersion: "v3", consentedBy: "client-user" } },
  { method: "GET", path: `/api/procedures?clientId=${clientId}`, body: undefined },
];
const officeRoutes: Array<{ method: string; path: string; body?: unknown }> = [
  { method: "GET", path: "/api/roles" },
  { method: "POST", path: "/api/roles", body: {} },
  { method: "GET", path: "/api/users" },
  { method: "POST", path: "/api/users", body: {} },
  { method: "GET", path: "/api/organizations" },
  { method: "POST", path: "/api/organizations", body: {} },
  { method: "POST", path: "/api/clients/import", body: {} },
  { method: "GET", path: "/api/tenant/settings" },
  { method: "PUT", path: "/api/tenant/settings", body: {} },
  { method: "GET", path: "/api/audit-events" },
  { method: "GET", path: "/api/grant-candidates" },
  { method: "POST", path: "/api/grant-candidates/generate", body: {} },
  { method: "POST", path: "/api/consultations/consultation-c1/approve", body: {} },
  { method: "POST", path: "/api/procedures/bulk-approve", body: { procedureCaseIds: ["procedure-c1"] } },
];

describe("client-company user API scope", { timeout: 120000 }, () => {
  describe("login", () => {
    it("returns the user kind from the memberships of the logged-in user", async () => {
      const { db } = await seed();
      const cases = [
        { email: "client-user@example.com", kind: "client" },
        { email: "owner-in-client@example.com", kind: "office" },
        { email: "owner@example.com", kind: "office" },
        { email: "department-user@example.com", kind: "office" },
        { email: "no-membership-user@example.com", kind: "office" },
      ];
      const actual: Array<{ email: string; kind: unknown }> = [];
      for (const testCase of cases) {
        const response = await loginResponse(db, testCase.email);
        expect(response.status).toBe(200);
        const body = (await response.json()) as { user: { kind?: unknown } };
        actual.push({ email: testCase.email, kind: body.user.kind });
      }
      expect(actual).toEqual(cases);
    });
    it("returns the current user kind from the login session and rejects unauthenticated requests", async () => {
      const { db } = await seed();
      const cases = [
        { email: clientUserEmail, kind: "client" },
        { email: "owner@example.com", kind: "office" },
      ];
      const actual = [];
      for (const testCase of cases) {
        const cookie = await loginCookie(db, testCase.email);
        const response = await request(db, cookie, "GET", "/api/auth/me");
        const body = (await response.json().catch(() => ({}))) as { user?: { kind?: string } };
        actual.push({ status: response.status, kind: body.user?.kind });
      }
      const unauthenticated = await request(db, "", "GET", "/api/auth/me");
      const protectedRoute = await request(db, "", "GET", "/api/consultations");
      expect({ actual, unauthenticated: await refusalOf("GET", "", unauthenticated) }).toEqual({
        actual: cases.map(({ kind }) => ({ status: 200, kind })),
        unauthenticated: await refusalOf("GET", "", protectedRoute),
      });
    });
  });

  describe("allowed routes for the client-company user of client C1", () => {
    it("submits a consultation for its own client without a forbidden refusal", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "POST", "/api/consultations", { clientId: "client-c1", subject: "Subject", body: "Body" });
      expect(await refusalOf("POST", "/api/consultations", response)).not.toMatchObject({ status: 403, error: "forbidden" });
    });

    it("does not return an unapproved auto-answered body when a client creates a consultation", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL] = "passed";
      let calls = 0;
      try {
        const response = await app.request(
          "/api/consultations",
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({ clientId: "client-c1", subject: "労働条件", body: "労働条件について教えてください" }),
          },
          {
            ...(env(db) as object),
            AI: {
              async run() {
                calls += 1;
                return {
                  response: JSON.stringify(
                    calls === 1
                      ? { articles: [{ lawTitle: "労働基準法", locator: "第1条" }] }
                      : {
                          body: "Private generated answer",
                          confidence: 0.95,
                          citedEvidenceIds: ["322AC0000000049-1-1"],
                          hasContradiction: false,
                          singleClearArticle: true,
                        },
                  ),
                  usage: { prompt_tokens: 12, completion_tokens: 25 },
                };
              },
            },
          } as never,
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { consultationId: string; disposition: string; answer?: { body?: string } };
        expect(body.disposition).toBe("auto_answered");
        expect(database.prepare("SELECT approved_by FROM answers WHERE consultation_id=?").get(body.consultationId)).toMatchObject({ approved_by: null });
        expect(body.answer?.body).toBeUndefined();
      } finally {
        delete modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL];
      }
    });

    it("hides the generated answer everywhere in the unapproved consultation creation response", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL] = "passed";
      let calls = 0;
      try {
        const response = await app.request(
          "/api/consultations",
          {
            method: "POST",
            headers: { cookie, "content-type": "application/json" },
            body: JSON.stringify({ clientId: "client-c1", subject: "労働条件", body: "労働条件について教えてください" }),
          },
          {
            ...(env(db) as object),
            AI: {
              async run() {
                calls += 1;
                return {
                  response: JSON.stringify(
                    calls === 1
                      ? { articles: [{ lawTitle: "労働基準法", locator: "第1条" }] }
                      : {
                          body: "Private generated answer",
                          confidence: 0.95,
                          citedEvidenceIds: ["322AC0000000049-1-1"],
                          hasContradiction: false,
                          singleClearArticle: true,
                        },
                  ),
                  usage: { prompt_tokens: 12, completion_tokens: 25 },
                };
              },
            },
          } as never,
        );
        expect(response.status).toBe(200);
        const body = (await response.json()) as { consultationId: string; disposition: string };
        expect(body.disposition).toBe("auto_answered");
        expect(database.prepare("SELECT approved_by, body FROM answers WHERE consultation_id=?").get(body.consultationId)).toMatchObject({
          approved_by: null,
          body: "Private generated answer",
        });
        expect(JSON.stringify(body)).not.toContain("Private generated answer");
      } finally {
        delete modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL];
      }
    });

    it("hides the unapproved answer everywhere in the consultation read response", async () => {
      const { db, database } = await seed();
      database.prepare("UPDATE consultations SET disposition=? WHERE id=?").run("auto_answered", "consultation-c1");
      database
        .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
        .run("answer-c1", "consultation-c1", "Private answer", 0.9, "auto_answered", null, now);
      database
        .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run("run-c1", "consultation-c1", "answer", "test-model", "hash", JSON.stringify(["322AC0000000049-1-1"]), 0.9, "auto_answered", now);
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/consultations/consultation-c1");
      expect(response.status).toBe(200);
      expect(await response.text()).not.toContain("Private answer");
    });

    it("returns the approved answer body with its citation list to a client-company user and to the office", async () => {
      const { db, database } = await seed();
      database
        .prepare(
          "INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)",
        )
        .run("evidence-c1-34-1", "law", "労働基準法", "第34条", "https://laws.e-gov.go.jp/law/322AC0000000049", "v1", null, null, now, "休憩の本文");
      database.prepare("UPDATE consultations SET disposition=?, status=? WHERE id=?").run("needs_review", "replied", "consultation-c1");
      database
        .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
        .run("answer-c1", "consultation-c1", "休憩は与えられます[1]。", 0.9, "needs_review", "office", now);
      database
        .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run("run-c1", "consultation-c1", "answer", "test-model", "hash", JSON.stringify(["evidence-c1-34-1"]), 0.9, "needs_review", now);
      const expectedAnswer = {
        body: "休憩は与えられます[1]。",
        citations: [expect.objectContaining({ evidenceId: "evidence-c1-34-1", locator: "第34条" })],
      };
      const clientResponse = await request(db, await loginCookie(db, clientUserEmail), "GET", "/api/consultations/consultation-c1");
      expect(clientResponse.status).toBe(200);
      const clientBody = (await clientResponse.json()) as { consultation: { answer?: unknown } };
      expect(clientBody.consultation.answer).toEqual(expectedAnswer);
      const officeResponse = await request(db, await loginCookie(db, "owner@example.com"), "GET", "/api/consultations/consultation-c1?clientId=client-c1");
      expect(officeResponse.status).toBe(200);
      const officeBody = (await officeResponse.json()) as { consultation: { answer?: unknown } };
      expect(officeBody.consultation.answer).toEqual(expectedAnswer);
    });

    it("updates the existing employee and collecting-info case on employee event resubmission", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const { applicableInsurance, ...incompleteEmployee } = joinEmployee;
      const first = await request(db, cookie, "POST", "/api/employee-events", { clientId: "client-c1", kind: "join", employee: incompleteEmployee });
      expect(first.status).toBe(200);
      const initial = (await first.json()) as { procedureCaseId: string; status: string };
      expect(initial.status).toBe("collecting_info");
      const employee = database.prepare("SELECT id FROM employees WHERE client_id=? AND display_name=?").get("client-c1", joinEmployee.displayName) as {
        id: string;
      };
      const second = await request(db, cookie, "POST", "/api/employee-events", {
        clientId: "client-c1",
        kind: "join",
        procedureCaseId: initial.procedureCaseId,
        employee: { ...incompleteEmployee, id: employee.id, applicableInsurance },
      });
      expect(second.status).toBe(200);
      const employees = database.prepare("SELECT id FROM employees WHERE client_id=? AND display_name=?").all("client-c1", joinEmployee.displayName);
      const procedures = database.prepare("SELECT id, status FROM procedure_cases WHERE client_id=? AND id != ?").all("client-c1", "procedure-c1");
      expect(employees).toEqual([{ id: employee.id }]);
      expect(procedures).toEqual([{ id: initial.procedureCaseId, status: "drafted" }]);
    });

    it("lists only the consultations of its own client", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/consultations");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { consultations: unknown };
      expect(idsOf(body.consultations, "id")).toEqual(["consultation-c1"]);
    });

    it("opens one consultation of its own client", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/consultations/consultation-c1");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { consultation: { id: string } };
      expect(body.consultation.id).toBe("consultation-c1");
    });

    it.each([
      { name: "unapproved", approvedBy: null, expectedAnswer: undefined },
      { name: "approved", approvedBy: "owner-a", expectedAnswer: "Private answer" },
    ])("shows only approved auto-answered consultation answers: $name", async ({ approvedBy, expectedAnswer }) => {
      const { db, database } = await seed();
      database.prepare("UPDATE consultations SET disposition=? WHERE id=?").run("auto_answered", "consultation-c1");
      database
        .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
        .run("answer-c1", "consultation-c1", "Private answer", 0.9, "auto_answered", approvedBy, now);
      database
        .prepare("INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?)")
        .run("run-c1", "consultation-c1", "answer", "test-model", "hash", JSON.stringify(["322AC0000000049-1-1"]), 0.9, "auto_answered", now);
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/consultations/consultation-c1");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { consultation: { answer?: { body: string; citations: unknown[] } } };
      if (approvedBy) expect(body.consultation.answer).toMatchObject({ body: expectedAnswer, citations: expect.any(Array) });
      else expect(JSON.stringify(body)).not.toContain("Private answer");
    });

    it("registers an employee event for its own client without a forbidden refusal", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "POST", "/api/employee-events", { clientId: "client-c1", kind: "join", employee: joinEmployee });
      expect(await refusalOf("POST", "/api/employee-events", response)).not.toMatchObject({ status: 403, error: "forbidden" });
    });

    it("drafts the same employee case when missing information is resubmitted", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const { applicableInsurance, ...incompleteEmployee } = joinEmployee;
      const first = await request(db, cookie, "POST", "/api/employee-events", { clientId: "client-c1", kind: "join", employee: incompleteEmployee });
      expect(first.status).toBe(200);
      const initial = (await first.json()) as { procedureCaseId: string; status: string; questions: unknown[] };
      expect(initial.status).toBe("collecting_info");
      expect(initial.questions.length).toBeGreaterThan(0);
      const second = await request(db, cookie, "POST", "/api/employee-events", {
        clientId: "client-c1",
        kind: "join",
        procedureCaseId: initial.procedureCaseId,
        employee: { ...incompleteEmployee, applicableInsurance },
      });
      expect(second.status).toBe(200);
      const result = (await second.json()) as { procedureCaseId: string; status: string };
      const employees = database.prepare("SELECT id FROM employees WHERE client_id=? AND display_name=?").all("client-c1", joinEmployee.displayName);
      const procedures = database.prepare("SELECT id, status FROM procedure_cases WHERE client_id=? AND id != ?").all("client-c1", "procedure-c1");
      expect({ employeeCount: employees.length, procedures, response: result }).toMatchObject({
        employeeCount: 1,
        procedures: [{ id: initial.procedureCaseId, status: "drafted" }],
        response: { procedureCaseId: initial.procedureCaseId, status: "drafted" },
      });
    });

    it("lists only the procedures of its own client", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/procedures");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { procedures: unknown };
      expect(idsOf(body.procedures, "id")).toEqual(["procedure-c1"]);
    });

    it("opens one procedure of its own client", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/procedures/procedure-c1");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { procedureCase: { id: string } };
      expect(body.procedureCase.id).toBe("procedure-c1");
    });

    it("records consent for its own client with the session user and reads consent", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const noticeVersion = (database.prepare("SELECT notice_version FROM consents WHERE client_id=?").get("client-c1") as { notice_version: string })
        .notice_version;
      const recorded = await request(db, cookie, "POST", "/api/consents", {
        clientId: "client-c1",
        noticeVersion,
        consentedBy: "spoofed-user",
      });
      expect(recorded.status).toBe(201);
      expect(await recorded.json()).toMatchObject({ clientId: "client-c1", noticeVersion, consentedBy: "client-user" });
      expect((database.prepare("SELECT consented_by FROM consents WHERE client_id=?").get("client-c1") as { consented_by: string }).consented_by).toBe(
        "client-user",
      );
      const read = await request(db, cookie, "GET", "/api/consents?clientId=client-c1");
      expect(read.status).toBe(200);
    });

    it("requests review for its own consultation", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "POST", "/api/consultations/consultation-c1/review-request", {});
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ id: "consultation-c1", status: "review_requested" });
    });

    it("answers missing information for its own procedure", async () => {
      const { db, database } = await seed();
      database.prepare("UPDATE procedure_cases SET status=?, kind=? WHERE id=?").run("collecting_info", "social_insurance_acquisition", "procedure-c1");
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "POST", "/api/procedures/procedure-c1/answer", { answers: { displayName: "Employee C1" } });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({ procedure: { id: "procedure-c1" } });
    });

    it("lists only the employees of its own client with the list fields and without pay or insurance", async () => {
      const { db, database } = await seed();
      insertEmployee(database, "employee-c1-full", "client-c1", "Full employee");
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      const cookie = await loginCookie(db, clientUserEmail);
      const response = await request(db, cookie, "GET", "/api/employees");
      expect(response.status).toBe(200);
      const body = (await response.json()) as { employees: Array<Record<string, unknown>> };
      expect(idsOf(body.employees, "id").sort()).toEqual(["employee-c1", "employee-c1-full"]);
      expect(body.employees).toContainEqual({
        id: "employee-c1",
        clientId: "client-c1",
        displayName: "Employee C1",
        hiredOn: null,
        leftOn: null,
        employmentType: null,
      });
      expect(body.employees).toContainEqual({
        id: "employee-c1-full",
        clientId: "client-c1",
        displayName: "Full employee",
        hiredOn: "2026-04-01",
        leftOn: "2026-12-01",
        employmentType: "正社員",
      });
    });
  });

  describe("consent of the client-company user of client C1", () => {
    const noticeVersionOf = async () =>
      ((await (await app.request("/api/notice", {}, { TENANT_AUTH_ENABLED: "true" } as never)).json()) as { noticeVersion: string }).noticeVersion;
    const consentRowsOf = (database: SqliteDatabase) =>
      database.prepare("SELECT client_id AS clientId, consented_by AS consentedBy FROM consents ORDER BY client_id, consented_by").all();

    it("records consent for its own client with the logged-in user as consentedBy, whatever values are sent", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const noticeVersion = await noticeVersionOf();
      const bodies = [
        { clientId: "client-c1", noticeVersion, consentedBy: "someone-else" },
        { noticeVersion, consentedBy: "owner-a" },
      ];
      const results = [];
      for (const body of bodies) {
        const response = await request(db, cookie, "POST", "/api/consents", body);
        const record = (await response.json().catch(() => ({}))) as { clientId?: string; consentedBy?: string; noticeVersion?: string };
        results.push({ status: response.status, clientId: record.clientId, consentedBy: record.consentedBy, noticeVersion: record.noticeVersion });
      }
      expect(results).toEqual([
        { status: 201, clientId: "client-c1", consentedBy: "client-user", noticeVersion },
        { status: 201, clientId: "client-c1", consentedBy: "client-user", noticeVersion },
      ]);
      expect(consentRowsOf(database)).toContainEqual({ clientId: "client-c1", consentedBy: "client-user" });
      expect(consentRowsOf(database)).not.toContainEqual({ clientId: "client-c1", consentedBy: "someone-else" });
    });

    it("refuses consent for another client of the same tenant and for a client of another tenant, and saves nothing", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const noticeVersion = await noticeVersionOf();
      const before = consentRowsOf(database);
      const results: Refusal[] = [];
      for (const clientId of ["client-c2", "client-b"]) {
        const response = await request(db, cookie, "POST", "/api/consents", { clientId, noticeVersion, consentedBy: "client-user" });
        results.push(await refusalOf("POST", "/api/consents", response));
      }
      expect(results).toEqual([
        { route: "POST /api/consents", status: 403, error: "forbidden" },
        { route: "POST /api/consents", status: 403, error: "forbidden" },
      ]);
      expect(consentRowsOf(database)).toEqual(before);
    });

    it("lets the client-company user consult and register an employee after recording its own consent", async () => {
      const { db, database } = await seed();
      database.prepare("DELETE FROM consents WHERE client_id = ?").run("client-c1");
      const cookie = await loginCookie(db, clientUserEmail);
      const consultation = { clientId: "client-c1", subject: "Subject", body: "Body" };
      const employeeEvent = { clientId: "client-c1", kind: "join", employee: joinEmployee };
      const withoutConsent = await request(db, cookie, "POST", "/api/consultations", consultation);
      const consent = await request(db, cookie, "POST", "/api/consents", {
        clientId: "client-c1",
        noticeVersion: await noticeVersionOf(),
        consentedBy: "client-user",
      });
      const withConsent = await request(db, cookie, "POST", "/api/consultations", consultation);
      const employee = await request(db, cookie, "POST", "/api/employee-events", employeeEvent);
      expect({
        withoutConsentRefused: withoutConsent.status !== 201,
        consentStatus: consent.status,
        consultationStatus: withConsent.status,
        employeeStatus: employee.status,
      }).toEqual({ withoutConsentRefused: true, consentStatus: 201, consultationStatus: 200, employeeStatus: 200 });
    });
  });

  describe("refused routes for the client-company user of client C1", () => {
    it("refuses another client of the same tenant and a client of another tenant on reads and writes", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const results: Refusal[] = [];
      for (const clientId of ["client-c2", "client-b"]) {
        for (const operation of clientCompanyForbidden(clientId)) {
          const response = await request(db, cookie, operation.method, operation.path, operation.body);
          results.push(await refusalOf(operation.method, operation.path, response));
        }
      }
      expect(results.filter((refusal) => refusal.status !== 403 || refusal.error !== "forbidden")).toEqual([]);
    });

    it("refuses one consultation or procedure of another client by id", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const paths = [
        "/api/consultations/consultation-c2",
        "/api/consultations/consultation-c2?clientId=client-c2",
        "/api/consultations/consultation-b?clientId=client-b",
        "/api/procedures/procedure-c2",
        "/api/procedures/procedure-c2?clientId=client-c2",
        "/api/procedures/procedure-b?clientId=client-b",
      ];
      const results: Refusal[] = [];
      for (const path of paths) results.push(await refusalOf("GET", path, await request(db, cookie, "GET", path)));
      expect(results.filter((refusal) => refusal.status !== 403 && refusal.status !== 404)).toEqual([]);
    });

    it("refuses consent, review requests, and procedure answers for another client without writing", async () => {
      const { db, database } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const noticeVersion = (database.prepare("SELECT notice_version FROM consents WHERE client_id=?").get("client-c1") as { notice_version: string })
        .notice_version;
      const results: Refusal[] = [];
      const initial = {
        consents: (database.prepare("SELECT COUNT(*) AS count FROM consents").get() as { count: number }).count,
        consultations: new Map(
          ["consultation-c2", "consultation-b"].map((id) => [
            id,
            (database.prepare("SELECT status FROM consultations WHERE id=?").get(id) as { status: string }).status,
          ]),
        ),
        procedures: new Map(
          ["procedure-c2", "procedure-b"].map((id) => [
            id,
            (database.prepare("SELECT status FROM procedure_cases WHERE id=?").get(id) as { status: string }).status,
          ]),
        ),
      };
      for (const [clientId, consultationId, procedureId] of [
        ["client-c2", "consultation-c2", "procedure-c2"],
        ["client-b", "consultation-b", "procedure-b"],
      ]) {
        const operations = [
          { method: "POST", path: "/api/consents", body: { clientId, noticeVersion, consentedBy: "client-user" } },
          { method: "GET", path: `/api/consents?clientId=${clientId}`, body: undefined },
          { method: "POST", path: `/api/consultations/${consultationId}/review-request`, body: {} },
          { method: "POST", path: `/api/procedures/${procedureId}/answer`, body: { answers: { displayName: "Other client employee" } } },
        ];
        for (const operation of operations)
          results.push(await refusalOf(operation.method, operation.path, await request(db, cookie, operation.method, operation.path, operation.body)));
      }
      expect(results.filter(({ route }) => route.startsWith("GET /api/consents?")).map(({ status }) => status)).toEqual([403, 403]);
      expect(results.every((refusal) => refusal.status === 403 || refusal.status === 404)).toBe(true);
      expect((database.prepare("SELECT COUNT(*) AS count FROM consents").get() as { count: number }).count).toBe(initial.consents);
      for (const [id, status] of initial.consultations)
        expect((database.prepare("SELECT status FROM consultations WHERE id=?").get(id) as { status: string }).status).toBe(status);
      for (const [id, status] of initial.procedures)
        expect((database.prepare("SELECT status FROM procedure_cases WHERE id=?").get(id) as { status: string }).status).toBe(status);
    });

    it("refuses every office route on reads and writes", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const results: Refusal[] = [];
      for (const route of officeRoutes) {
        const response = await request(db, cookie, route.method, route.path, route.body);
        results.push(await refusalOf(route.method, route.path, response));
      }
      expect(results.filter((refusal) => refusal.status !== 403)).toEqual([]);
    });

    it("refuses the employees of another client of the same tenant and of another tenant", async () => {
      const { db, database } = await seed();
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      insertEmployee(database, "employee-b-full", "client-b", "Other tenant employee");
      const cookie = await loginCookie(db, clientUserEmail);
      const results: Refusal[] = [];
      for (const path of ["/api/employees?clientId=client-c2", "/api/employees?clientId=client-b"]) {
        results.push(await refusalOf("GET", path, await request(db, cookie, "GET", path)));
      }
      expect(results.filter((refusal) => refusal.status !== 403 || refusal.error !== "forbidden")).toEqual([]);
    });

    it("refuses the employees of client C1 for a client-company user of tenant B and lists only its own client's employees", async () => {
      const { db, database } = await seed();
      insertEmployee(database, "employee-b-full", "client-b", "Other tenant employee");
      const { passwordHash } = migratedTemplate();
      database
        .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
        .run("client-user-b", "tenant-b", "client-user-b@example.com", passwordHash, null, now);
      database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("client-user-b", "org-b");
      const cookie = await loginCookie(db, "client-user-b@example.com");
      const refused = await request(db, cookie, "GET", "/api/employees?clientId=client-c1");
      expect(await refusalOf("GET", "/api/employees?clientId=client-c1", refused)).toMatchObject({ status: 403, error: "forbidden" });
      const own = await request(db, cookie, "GET", "/api/employees");
      expect(own.status).toBe(200);
      expect(idsOf(((await own.json()) as { employees: unknown }).employees, "id")).toEqual(["employee-b-full"]);
    });
  });

  describe("employees of client C1 for office users", () => {
    it("lists the employees of client C1 and no client C2 row for an office user granted client-and-employee-register on viewable organizations", async () => {
      const { db, database } = await seed();
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("employee-register-role", "tenant-a", "Employee register", now);
      database
        .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)")
        .run("employee-register-role", "client-and-employee-register", "viewable-organizations");
      database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("department-user", "employee-register-role");
      database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("department-user", "org-c1");
      const cookie = await loginCookie(db, "department-user@example.com");
      const filtered = await request(db, cookie, "GET", "/api/employees?clientId=client-c1");
      expect(filtered.status).toBe(200);
      expect(idsOf(((await filtered.json()) as { employees: unknown }).employees, "id")).toEqual(["employee-c1"]);
      const listed = await request(db, cookie, "GET", "/api/employees");
      expect(listed.status).toBe(200);
      expect(idsOf(((await listed.json()) as { employees: unknown }).employees, "clientId")).not.toContain("client-c2");
    });

    it("refuses the employees of client C1 for an office user without client-and-employee-register", async () => {
      const { db, database } = await seed();
      const { passwordHash } = migratedTemplate();
      database
        .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
        .run("viewable-orgs", "tenant-a", "viewable-orgs@example.com", passwordHash, null, now);
      database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("consultation-view-role", "tenant-a", "Consultation view", now);
      database
        .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)")
        .run("consultation-view-role", "consultation-view", "viewable-organizations");
      database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("viewable-orgs", "consultation-view-role");
      database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("viewable-orgs", "org-c1");
      const cookie = await loginCookie(db, "viewable-orgs@example.com");
      const response = await request(db, cookie, "GET", "/api/employees?clientId=client-c1");
      expect(await refusalOf("GET", "/api/employees?clientId=client-c1", response)).toMatchObject({ status: 403, error: "forbidden" });
    });

    it("lists the employees of client C1 for the Owner of the tenant", async () => {
      const { db, database } = await seed();
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      const cookie = await loginCookie(db, "owner@example.com");
      const response = await request(db, cookie, "GET", "/api/employees?clientId=client-c1");
      expect(response.status).toBe(200);
      expect(idsOf(((await response.json()) as { employees: unknown }).employees, "id")).toEqual(["employee-c1"]);
    });

    it("refuses the employees of client C1 for a SuperAdmin", async () => {
      const { db, database } = await seed();
      database.prepare("UPDATE users SET role=?, tenant_id=? WHERE id=?").run("SuperAdmin", null, "department-user");
      const cookie = await loginCookie(db, "department-user@example.com");
      const response = await request(db, cookie, "GET", "/api/employees?clientId=client-c1");
      expect(await refusalOf("GET", "/api/employees?clientId=client-c1", response)).toMatchObject({ status: 403, error: "forbidden" });
    });
  });

  describe("client-company user with an assigned role", () => {
    const assignConsultationViewRole = (database: SqliteDatabase) => {
      database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("assigned-role", "tenant-a", "Assigned role", now);
      database
        .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)")
        .run("assigned-role", "consultation-view", "viewable-organizations");
      database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run("assigned-role", "user-manage", "tenant");
      database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("client-user", "assigned-role");
      database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("client-user", "org-c2");
    };

    it("refuses every office route on reads and writes", async () => {
      const { db, database } = await seed();
      assignConsultationViewRole(database);
      const cookie = await loginCookie(db, clientUserEmail);
      const results: Refusal[] = [];
      for (const route of officeRoutes) {
        const response = await request(db, cookie, route.method, route.path, route.body);
        results.push(await refusalOf(route.method, route.path, response));
      }
      expect(results.filter((refusal) => refusal.status !== 403)).toEqual([]);
    });

    it("keeps the allowed writes for its own client without a forbidden refusal", async () => {
      const { db, database } = await seed();
      assignConsultationViewRole(database);
      const cookie = await loginCookie(db, clientUserEmail);
      const writes = [
        { method: "POST", path: "/api/consultations", body: { clientId: "client-c1", subject: "Subject", body: "Body" } },
        { method: "POST", path: "/api/employee-events", body: { clientId: "client-c1", kind: "join", employee: joinEmployee } },
      ];
      const results: Refusal[] = [];
      for (const write of writes) {
        results.push(await refusalOf(write.method, write.path, await request(db, cookie, write.method, write.path, write.body)));
      }
      expect(results.filter((refusal) => refusal.status === 403 && refusal.error === "forbidden")).toEqual([]);
    });

    it("lists only the rows of its own client for consultations, procedures and employees", async () => {
      const { db, database } = await seed();
      assignConsultationViewRole(database);
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      const cookie = await loginCookie(db, clientUserEmail);
      const cases = [
        { path: "/api/consultations", key: "consultations", idKey: "id", expectedIds: ["consultation-c1"] },
        { path: "/api/procedures", key: "procedures", idKey: "id", expectedIds: ["procedure-c1"] },
        { path: "/api/employees", key: "employees", idKey: "id", expectedIds: ["employee-c1"] },
      ];
      const actual: Array<{ path: string; status: number; ids: unknown }> = [];
      for (const testCase of cases) {
        const response = await request(db, cookie, "GET", testCase.path);
        const body = (await response.json().catch(() => ({}))) as Record<string, unknown>;
        const ids = response.status === 200 ? idsOf(body[testCase.key], testCase.idKey) : undefined;
        actual.push({ path: testCase.path, status: response.status, ids });
      }
      expect(actual).toEqual(cases.map((testCase) => ({ path: testCase.path, status: 200, ids: testCase.expectedIds })));
    });

    it("refuses the routes of another client with status 403 and error forbidden", async () => {
      const { db, database } = await seed();
      assignConsultationViewRole(database);
      insertEmployee(database, "employee-c2-full", "client-c2", "Other client employee");
      const cookie = await loginCookie(db, clientUserEmail);
      const results: Refusal[] = [];
      for (const operation of [...clientCompanyForbidden("client-c2"), { method: "GET", path: "/api/employees?clientId=client-c2", body: undefined }]) {
        results.push(await refusalOf(operation.method, operation.path, await request(db, cookie, operation.method, operation.path, operation.body)));
      }
      expect(results.filter((refusal) => refusal.status !== 403 || refusal.error !== "forbidden")).toEqual([]);
    });
  });

  describe("default deny", () => {
    it("refuses every registered route that the client-company allow list does not permit", async () => {
      const { db } = await seed();
      const cookie = await loginCookie(db, clientUserEmail);
      const exemptPaths = ["/health", "/api/notice", "/api/terms/current"];
      const isExempt = (path: string) => exemptPaths.includes(path) || path.startsWith("/api/auth/");
      const checked = app.routes
        .filter((route) => route.method !== "ALL" && route.path !== "/*")
        .map((route) => ({ method: route.method, path: route.path.replace(/:[A-Za-z]+/g, "sample-id") }))
        .filter((route) => !isExempt(route.path) && !isClientCompanyUserRouteAllowed(route.method, route.path));
      const results: Refusal[] = [];
      for (const route of checked) {
        const body = route.method === "GET" || route.method === "DELETE" ? undefined : {};
        results.push(await refusalOf(route.method, route.path, await request(db, cookie, route.method, route.path, body)));
      }
      expect(checked.map((route) => `${route.method} ${route.path}`)).toEqual(
        expect.arrayContaining(["POST /api/consultations/sample-id/approve", "PUT /api/tenant/settings", "POST /api/eval/judge"]),
      );
      expect(results.filter((refusal) => refusal.status !== 403)).toEqual([]);
    });
  });
});
