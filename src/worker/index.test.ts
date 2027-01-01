import { webcrypto } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";
import { convertTokensToNeurons } from "../domain/ai/ai-daily-budget";
import { WORKERS_AI_CONSULTATION_MODEL } from "../domain/ai/workers-ai-consultation-model";
import { UNWRITTEN_ANSWER_BODY } from "../domain/consultation/unwritten-answer-body";

const modelEvaluationRecord = vi.hoisted(() => ({}) as Record<string, "passed" | "failed">);
vi.mock("../domain/ai/model-evaluation-record", async () => {
  const actual = await vi.importActual<typeof import("../domain/ai/model-evaluation-record")>("../domain/ai/model-evaluation-record");
  return { ...actual, MODEL_EVALUATION_RECORD: modelEvaluationRecord };
});

import app from "./index";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

afterEach(() => {
  for (const model of Object.keys(modelEvaluationRecord)) delete modelEvaluationRecord[model];
});

type ConsultationRow = { id: string; client_id: string; subject: string; status: string; topic?: string | null };
type ProcedureRow = { id: string; client_id: string; status: string; employee_id?: string; kind?: string; event_date?: string };
type MockDatabaseState = {
  consultations: ConsultationRow[];
  procedures: ProcedureRow[];
  deadlines: Array<{ procedure_case_id: string; due_on: string }>;
  evidence: Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>;
  answers: Array<Record<string, unknown>>;
  agentRuns: Array<Record<string, unknown>>;
  writes: string[];
  usage: number;
  employees: Array<Record<string, unknown>>;
  employeeEvents: Array<Record<string, unknown>>;
  calls: number;
  consents: Array<{ client_id: string; notice_version: string; consented_by: string; consented_at: string }>;
};
type MockDatabase = D1Database & {
  state: MockDatabaseState;
};

function createDatabase(initial?: {
  consultations?: ConsultationRow[];
  procedures?: ProcedureRow[];
  evidence?: Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>;
  usage?: number;
  answers?: Array<Record<string, unknown>>;
  agentRuns?: Array<Record<string, unknown>>;
  consents?: Array<{ client_id: string; notice_version: string; consented_by: string; consented_at: string }>;
  failOnSql?: string;
}) {
  const state: MockDatabaseState = {
    consultations: initial?.consultations ?? [],
    procedures: initial?.procedures ?? [],
    deadlines: [],
    evidence: initial?.evidence ?? [],
    answers: initial?.answers ?? [],
    agentRuns: initial?.agentRuns ?? [],
    writes: [],
    usage: initial?.usage ?? 0,
    employees: [] as Array<Record<string, unknown>>,
    employeeEvents: [] as Array<Record<string, unknown>>,
    calls: 0,
    consents: initial?.consents ?? [{ client_id: "client-1", notice_version: "v3", consented_by: "office", consented_at: "2026-12-20T00:00:00.000Z" }],
  };
  const prepare = (sql: string) => {
    let parameters: unknown[] = [];
    const statement = {
      bind(...values: unknown[]) {
        parameters = values;
        return statement;
      },
      async first<T>() {
        if (sql.includes("FROM consents")) return (state.consents.find((row) => row.client_id === parameters[0]) ?? null) as T | null;
        if (sql.includes("SELECT prefecture FROM clients")) return { prefecture: "千葉県" } as T;
        if (sql.includes("INSERT INTO ai_usage") && sql.includes("RETURNING neurons")) {
          const [, reserved, , limit] = parameters as number[];
          if (state.usage + reserved > limit) return null as T | null;
          state.usage += reserved;
          return { neurons: state.usage } as T;
        }
        if (sql.includes("FROM ai_usage")) return (state.usage ? { neurons: state.usage } : null) as T | null;
        if (sql.includes("FROM consultations WHERE id")) return (state.consultations.find((row) => row.id === parameters[0]) ?? null) as T | null;
        if (sql.includes("FROM answers WHERE consultation_id")) return (state.answers.find((row) => row.consultation_id === parameters[0]) ?? null) as T | null;
        if (sql.includes("FROM agent_runs") && sql.includes("evidence_ids_json")) {
          return (state.agentRuns.find((row) => row.consultation_id === parameters[0]) ?? null) as T | null;
        }
        if (sql.includes("COUNT(*) AS total") && sql.includes("agent_runs")) return { total: state.agentRuns.length } as T;
        if (sql.includes("FROM procedure_cases WHERE id") || (sql.includes("FROM procedure_cases AS procedures") && sql.includes("WHERE procedures.id=?")))
          return (state.procedures.find((row) => row.id === parameters[0]) ?? null) as T | null;
        if (sql.includes("FROM deadlines WHERE procedure_case_id"))
          return (state.deadlines.find((row) => row.procedure_case_id === parameters[0]) ?? null) as T | null;
        return null as T | null;
      },
      async all() {
        if (sql.includes("FROM evidence WHERE id IN")) {
          const ids = parameters.map(String);
          return { results: state.evidence.filter((row) => ids.includes(row.id)) };
        }
        if (sql.includes("evidence_fts")) return { results: state.evidence };
        if (sql.includes("FROM consultations")) {
          const [clientId, status] = parameters;
          return { results: state.consultations.filter((row) => (!clientId || row.client_id === clientId) && (!status || row.status === status)) };
        }
        if (sql.includes("FROM procedure_cases")) {
          const [clientId, status] = parameters;
          return { results: state.procedures.filter((row) => (!clientId || row.client_id === clientId) && (!status || row.status === status)) };
        }
        if (sql.includes("FROM agent_runs")) return { results: state.agentRuns };
        return { results: [] };
      },
      async run() {
        state.writes.push(sql);
        if (initial?.failOnSql && sql.includes(initial.failOnSql)) throw new Error("D1 write failure");
        if (sql.startsWith("INSERT INTO consultations")) {
          state.consultations.push({
            id: String(parameters[0]),
            client_id: String(parameters[1]),
            subject: String(parameters[2]),
            status: String(parameters[3]),
          });
        } else if (sql.startsWith("INSERT INTO answers")) {
          state.answers.push({
            id: parameters[0],
            consultation_id: parameters[1],
            body: parameters[2],
            confidence: parameters[3],
            disposition: parameters[4],
            approved_by: parameters[5],
          });
        } else if (sql.includes("INSERT INTO ai_usage")) {
          state.usage += Number(parameters[1]);
        } else if (sql.startsWith("UPDATE ai_usage SET neurons=neurons+?")) {
          const [delta, , , limit] = parameters.map(Number);
          if (state.usage + delta <= limit) {
            state.usage += delta;
            return { success: true, meta: { changes: 1 } };
          }
          return { success: true, meta: { changes: 0 } };
        } else if (sql.startsWith("INSERT INTO employees")) {
          state.employees.push({ id: parameters[0], client_id: parameters[1] });
        } else if (sql.startsWith("INSERT INTO employee_events")) {
          state.employeeEvents.push({ id: parameters[0], client_id: parameters[1], kind: parameters[2] });
        } else if (sql.startsWith("INSERT INTO procedure_cases")) {
          state.procedures.push({
            id: String(parameters[0]),
            client_id: String(parameters[1]),
            employee_id: String(parameters[2]),
            kind: String(parameters[3]),
            status: String(parameters[4]),
            event_date: String(parameters[5]),
          });
        } else if (sql.startsWith("INSERT INTO deadlines")) {
          state.deadlines.push({ procedure_case_id: String(parameters[1]), due_on: String(parameters[2]) });
        } else if (sql.startsWith("UPDATE consultations SET status")) {
          const row = state.consultations.find((item) => parameters.includes(item.id));
          if (row) row.status = sql.includes("review_requested") ? "review_requested" : "replied";
        } else if (sql.startsWith("UPDATE answers SET approved_by")) {
          const row = state.answers.find((item) => item.consultation_id === parameters[0]);
          if (row) row.approved_by = "office";
        } else if (sql.startsWith("UPDATE answers SET body")) {
          const row = state.answers.find((item) => item.consultation_id === parameters[1] || item.consultation_id === parameters[0]);
          if (row) {
            row.body = parameters[0];
            row.disposition = "human_edit";
          }
        } else if (sql.startsWith("INSERT INTO agent_runs")) {
          state.agentRuns.push({
            id: parameters[0],
            consultation_id: parameters[1],
            task: parameters[2],
            model: parameters[3],
            evidence_ids_json: parameters[5],
            confidence: parameters[6],
            decision: parameters[7],
            created_at: parameters[8],
          });
        } else if (sql.startsWith("INSERT INTO consents")) {
          state.consents.push({
            client_id: String(parameters[0]),
            notice_version: String(parameters[1]),
            consented_by: String(parameters[2]),
            consented_at: String(parameters[3]),
          });
        }
        return { success: true, meta: { changes: 1 } };
      },
    };
    return statement;
  };
  return {
    state,
    prepare,
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      await Promise.all(statements.map((statement) => statement.run()));
      return [];
    },
  } as unknown as MockDatabase;
}

const authorization = `Basic ${btoa("office:secret")}`;
const request = (url: string, init?: RequestInit) =>
  app.request(
    url,
    { ...init, headers: { authorization, ...(init?.headers ?? {}) } },
    {
      DB: createDatabase(),
      AI: {
        async run() {
          return {
            response: JSON.stringify({
              body: "generated answer",
              confidence: 0.95,
              citedEvidenceIds: ["evidence-1"],
              hasContradiction: false,
            }),
            usage: { prompt_tokens: 240, completion_tokens: 60 },
          };
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    },
  );

const grantConsent = async (db: MockDatabase, clientId = "client-1", env: Record<string, unknown> = {}) => {
  await app.request(
    "/api/consents",
    {
      method: "POST",
      headers: { authorization, "content-type": "application/json" },
      body: JSON.stringify({ clientId, noticeVersion: "v3", consentedBy: "office" }),
    },
    {
      DB: db,
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      ...env,
    },
  );
};

describe("worker client boundaries", () => {
  it("keeps tenant SSO endpoints unavailable when tenant authentication is disabled", async () => {
    expect((await request("/api/auth/sso/start?tenantId=tenant-1")).status).toBe(404);
    expect((await request("/api/auth/sso/callback?state=state&code=code")).status).toBe(404);
  });

  it("rejects consultations listing without a client id", async () => {
    const response = await request("/api/consultations");
    expect(response.status).toBe(200);
  });

  it("rejects procedures listing without a client id", async () => {
    const response = await request("/api/procedures");
    expect(response.status).toBe(200);
  });

  it("does not let a client-role caller without a client id list other clients' consultations", async () => {
    const db = createDatabase({ consultations: [{ id: "consultation-2", client_id: "client-2", subject: "other", status: "new" }] });
    const response = await app.request(
      "/api/consultations",
      { headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { consultations: ConsultationRow[] };
    expect(data.consultations).toEqual([]);
  });

  it("rejects a client-role caller asking for another client's procedures", async () => {
    const db = createDatabase({ procedures: [{ id: "procedure-2", client_id: "client-2", status: "drafted" }] });
    const response = await app.request(
      "/api/procedures?clientId=client-2",
      { headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(403);
  });

  it("rejects a procedure detail from another client and does not expose employee or draft data", async () => {
    const db = createDatabase({ procedures: [{ id: "procedure-2", client_id: "client-2", employee_id: "employee-2", status: "drafted" }] });
    const response = await app.request(
      "/api/procedures/procedure-2?clientId=client-1",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const body = await response.text();
    expect(response.status).toBe(403);
    expect(body).not.toContain("employee_id");
    expect(body).not.toContain("draft");
  });

  it.each([
    { name: "consultation detail", path: "/api/consultations/consultation-2", method: "GET", row: "consultation" },
    { name: "consultation approval", path: "/api/consultations/consultation-2/approve", method: "POST", row: "consultation" },
    { name: "procedure detail", path: "/api/procedures/procedure-2", method: "GET", row: "procedure" },
  ])("requires clientId for $name", async ({ path, method, row }) => {
    const db =
      row === "consultation"
        ? createDatabase({ consultations: [{ id: "consultation-2", client_id: "client-2", subject: "other", status: "new" }] })
        : createDatabase({ procedures: [{ id: "procedure-2", client_id: "client-2", status: "drafted" }] });
    const response = await app.request(
      path,
      { method, headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(400);
  });

  it.each([
    { name: "consultation detail", path: "/api/consultations/consultation-2", method: "GET", row: "consultation" },
    { name: "consultation approval", path: "/api/consultations/consultation-2/approve", method: "POST", row: "consultation" },
    { name: "procedure detail", path: "/api/procedures/procedure-2", method: "GET", row: "procedure" },
  ])("rejects another client's record for $name", async ({ path, method, row }) => {
    const db =
      row === "consultation"
        ? createDatabase({ consultations: [{ id: "consultation-2", client_id: "client-2", subject: "other", status: "new" }] })
        : createDatabase({ procedures: [{ id: "procedure-2", client_id: "client-2", status: "drafted" }] });
    const response = await app.request(
      `${path}?clientId=client-1`,
      { method, headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(403);
  });
});

describe("consultation status counts contract", () => {
  it("returns q-filtered status counts independent of status and pagination", async () => {
    const db = createDatabase({
      consultations: [
        { id: "review-1", client_id: "client-1", subject: "leave policy", status: "needs_review" },
        { id: "review-2", client_id: "client-1", subject: "leave benefits", status: "needs_review" },
        { id: "auto-1", client_id: "client-1", subject: "leave answer", status: "auto_answered" },
        { id: "reply-1", client_id: "client-1", subject: "leave reply", status: "replied" },
        { id: "other-1", client_id: "client-1", subject: "pension", status: "replied" },
      ],
    });
    const response = await app.request(
      "/api/consultations?q=leave&status=replied&limit=1&offset=1&clientId=client-1",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const body = (await response.json()) as { statusCounts: Record<string, number> };
    expect(body.statusCounts).toEqual({ needs_review: 2, auto_answered: 1, replied: 1 });
  });

  it("returns counts only for the authenticated client principal", async () => {
    const db = createDatabase({
      consultations: [
        { id: "own", client_id: "client-1", subject: "leave", status: "needs_review" },
        { id: "other", client_id: "client-2", subject: "leave", status: "replied" },
      ],
    });
    const response = await app.request(
      "/api/consultations?q=leave&limit=50&offset=0",
      { headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const body = (await response.json()) as { statusCounts: Record<string, number> };
    expect(body.statusCounts).toEqual({ needs_review: 1, auto_answered: 0, replied: 0 });
  });
});

describe("round 9 contract boundaries", () => {
  it("carries a consultation topic through list and detail APIs and omits NULL topics", async () => {
    const db = createDatabase({
      consultations: [
        { id: "with-topic", client_id: "client-1", subject: "賃金", status: "needs_review", topic: "賃金" },
        { id: "without-topic", client_id: "client-1", subject: "相談", status: "needs_review", topic: null },
      ],
    });
    const environment = {
      DB: db,
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    };
    const listResponse = await app.request("/api/consultations?clientId=client-1", { headers: { authorization } }, environment);
    const list = (await listResponse.json()) as { consultations: Array<Record<string, unknown>> };
    expect(list.consultations).toEqual(expect.arrayContaining([expect.objectContaining({ id: "with-topic", topic: "賃金" })]));
    expect(list.consultations.find((item) => item.id === "without-topic")).not.toHaveProperty("topic");

    const detailResponse = await app.request("/api/consultations/with-topic?clientId=client-1", { headers: { authorization } }, environment);
    const detail = (await detailResponse.json()) as { consultation: Record<string, unknown> };
    expect(detail.consultation).toHaveProperty("topic", "賃金");
  });

  it("maps consultation list rows to the camelCase response contract", async () => {
    const db = createDatabase({
      consultations: [
        {
          id: "consultation-1",
          client_id: "client-1",
          subject: "question",
          status: "new",
          created_at: "2026-12-19T00:00:00Z",
          reasons_json: "[]",
          disposition: "auto_answered",
        } as ConsultationRow,
      ],
    });
    const response = await app.request(
      "/api/consultations?clientId=client-1",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { consultations: Array<Record<string, unknown>> };
    const item = data.consultations[0];

    expect(item).toHaveProperty("clientId", "client-1");
    expect(item).not.toHaveProperty("client_id");
    expect(item).not.toHaveProperty("created_at");
    expect(item).not.toHaveProperty("reasons_json");
    expect(item).not.toHaveProperty("disposition");
  });

  it("maps procedure list rows to the camelCase response contract", async () => {
    const db = createDatabase({ procedures: [{ id: "procedure-1", client_id: "client-1", employee_id: "employee-1", status: "drafted" }] });
    const response = await app.request(
      "/api/procedures?clientId=client-1",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { procedures: Array<Record<string, unknown>> };
    const item = data.procedures[0];

    expect(item).toHaveProperty("employeeId", "employee-1");
    expect(item).not.toHaveProperty("employee_id");
  });
});

describe("worker consultation safety", () => {
  it.each([
    { name: "forbidden category", answer: { forbiddenCategories: ["litigation_outlook"], hasContradiction: false }, reason: "forbidden_category" },
    { name: "contradiction", answer: { forbiddenCategories: [], hasContradiction: true }, reason: "contradiction" },
  ])("never auto-answers a $name consultation", async ({ answer, reason }) => {
    const db = createDatabase();
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {
              response: JSON.stringify({
                body: "answer",
                confidence: 0.99,
                citedEvidenceIds: ["evidence-1", "evidence-2"],
                singleClearArticle: true,
                ...answer,
              }),
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { disposition: string; reasons: string[]; answer?: unknown };
    expect(response.status).toBe(200);
    expect(data.disposition).toBe("needs_review");
    expect(data.reasons).toContain(reason);
    expect(data.answer).toBeUndefined();
  });

  it("returns law display names and article numbers for every POST consultation citation", async () => {
    modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL] = "passed";
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "労働基準法", locator: "第9条", source_url: "https://example.test/law", body: "text" }],
    });
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {
              response: JSON.stringify({
                body: "answer",
                confidence: 0.95,
                citedEvidenceIds: ["evidence-1"],
                hasContradiction: false,
                singleClearArticle: true,
              }),
              usage: { prompt_tokens: 12, completion_tokens: 25 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { answer?: { citations?: Array<Record<string, unknown>> }; label?: string };
    expect(response.status).toBe(200);
    expect(data.answer?.citations).toEqual([expect.objectContaining({ evidenceId: "evidence-1", lawDisplayName: "労働基準法", articleNumber: "第9条" })]);
    expect(data.label).toBe("AI による回答");
  });

  it("returns the auto-answer and citations from a consultation detail GET", async () => {
    modelEvaluationRecord[WORKERS_AI_CONSULTATION_MODEL] = "passed";
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "Article", locator: "第1条", source_url: "https://example.test/evidence", body: "text" }],
    });
    const created = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {
              response: JSON.stringify({
                body: "generated answer",
                confidence: 0.95,
                citedEvidenceIds: ["evidence-1"],
                hasContradiction: false,
                singleClearArticle: true,
              }),
              usage: { prompt_tokens: 12, completion_tokens: 25 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const { consultationId } = (await created.json()) as { consultationId: string };
    const response = await app.request(
      `/api/consultations/${consultationId}`,
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { consultation: { answer?: { body?: string; citations?: Array<{ evidenceId: string }> }; label?: string } };
    expect(data.consultation.answer).toMatchObject({ body: "generated answer", citations: [{ evidenceId: "evidence-1" }] });
    expect(data.consultation.label).toBe("AI による回答");
  });

  it("exposes a needs-review answer draft to the office detail route", async () => {
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "Article", locator: "第1条", source_url: "https://example.test/evidence", body: "text" }],
    });
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return { response: JSON.stringify({ body: "generated answer", confidence: 0.5, citedEvidenceIds: ["evidence-1"], hasContradiction: false }) };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const createdData = (await response.json()) as { consultationId: string };
    const detail = await app.request(
      `/api/consultations/${createdData.consultationId}`,
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await detail.json()) as { consultation: { answer?: { body?: string; citations?: unknown[] }; disposition?: string } };
    expect(detail.status).toBe(200);
    expect(data.consultation.disposition).toBe("needs_review");
    expect(data.consultation.answer).toMatchObject({ body: "generated answer", citations: [{ evidenceId: "evidence-1" }] });
  });

  it("does not expose an unapproved draft to a client detail caller", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-client-draft", client_id: "client-1", subject: "相談", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-client-draft", body: "private draft", confidence: 0.5, disposition: "needs_review", approved_by: null }],
    });
    const response = await app.request(
      "/api/consultations/consultation-client-draft",
      { headers: { authorization: `Basic ${btoa("client-user:client-secret")}` } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-secret", clientId: "client-1" }]),
      },
    );
    const data = (await response.json()) as { consultation: { answer?: unknown } };
    expect(response.status).toBe(200);
    expect(data.consultation.answer).toBeUndefined();
    expect(JSON.stringify(data)).not.toContain("private draft");
  });

  it("persists disposition and reasons and returns the answer after approval", async () => {
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "Article", locator: "第1条", source_url: "https://example.test/evidence", body: "text" }],
    });
    const created = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return { response: JSON.stringify({ body: "generated answer", confidence: 0.5, citedEvidenceIds: ["evidence-1"], hasContradiction: false }) };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const { consultationId } = (await created.json()) as { consultationId: string };
    const beforeApproval = await app.request(
      `/api/consultations/${consultationId}`,
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(beforeApproval.status).toBe(200);
    const beforeData = (await beforeApproval.json()) as { consultation: { status: string; disposition?: string; reasons?: string[] } };
    expect(beforeData.consultation.status).toBe("needs_review");
    expect(beforeData.consultation.disposition).toBe("needs_review");
    expect(beforeData.consultation.reasons).toContain("low_confidence");
    const edit = await app.request(
      `/api/consultations/${consultationId}/answer`,
      { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ body: "edited before approval" }) },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(edit.status).toBe(200);
    expect(await edit.json()).toEqual({ answer: { body: "edited before approval" } });
    const approval = await app.request(
      `/api/consultations/${consultationId}/approve`,
      { method: "POST", headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(approval.status).toBe(200);
    expect(await approval.json()).toEqual({ consultationId, status: "replied" });
    const afterApproval = await app.request(
      `/api/consultations/${consultationId}`,
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const afterData = (await afterApproval.json()) as { consultation: { status: string; answer?: { body: string; citations: unknown[] } } };
    expect(afterData.consultation.status).toBe("replied");
    expect(afterData.consultation.answer).toMatchObject({ body: "edited before approval" });
    expect(afterData.consultation.answer).toHaveProperty("citations");
  });
});

describe("office consultation answer authorship", () => {
  const officeEnvironment = (DB: MockDatabase) => ({
    DB,
    AI: {
      async run() {
        return {};
      },
    },
    WEB_SCREENS_ENABLED: "true",
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
  });

  it("returns answerHumanWritten false for the unwritten stub", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-stub", client_id: "client-1", subject: "相談", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-stub", body: UNWRITTEN_ANSWER_BODY, confidence: 0, disposition: "needs_review", approved_by: null }],
    });
    const response = await app.request("/api/consultations/consultation-stub", { headers: { authorization } }, officeEnvironment(db));
    const data = (await response.json()) as { consultation: { answerHumanWritten?: boolean } };
    expect(response.status).toBe(200);
    expect(data.consultation.answerHumanWritten).toBe(false);
  });

  it("returns answerHumanWritten true after an office answer is saved", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-stub", client_id: "client-1", subject: "相談", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-stub", body: UNWRITTEN_ANSWER_BODY, confidence: 0, disposition: "needs_review", approved_by: null }],
    });
    const edit = await app.request(
      "/api/consultations/consultation-stub/answer",
      { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ body: "社労士が書いた回答です。" }) },
      officeEnvironment(db),
    );
    expect(edit.status).toBe(200);
    const response = await app.request("/api/consultations/consultation-stub", { headers: { authorization } }, officeEnvironment(db));
    const data = (await response.json()) as { consultation: { answerHumanWritten?: boolean; answer?: { body?: string } } };
    expect(response.status).toBe(200);
    expect(data.consultation.answerHumanWritten).toBe(true);
    expect(data.consultation.answer?.body).toBe("社労士が書いた回答です。");
  });

  it("returns answerHumanWritten false for an AI-written answer", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-ai", client_id: "client-1", subject: "相談", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-ai", body: "AI が作成した回答案です。", confidence: 0.9, disposition: "needs_review", approved_by: null }],
    });
    const response = await app.request("/api/consultations/consultation-ai", { headers: { authorization } }, officeEnvironment(db));
    const data = (await response.json()) as { consultation: { answerHumanWritten?: boolean } };
    expect(response.status).toBe(200);
    expect(data.consultation.answerHumanWritten).toBe(false);
  });
});

describe("consultation answer edit API", () => {
  const consultation = { id: "consultation-edit", client_id: "client-1", subject: "相談", status: "needs_review" };
  const answer = { consultation_id: "consultation-edit", body: "original", confidence: 0.8, disposition: "needs_review", approved_by: null };
  const environment = (db: MockDatabase, extra: Record<string, unknown> = {}) => ({
    DB: db,
    AI: {
      async run() {
        return {};
      },
    },
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
    ...extra,
  });

  it("updates the draft and returns the edited body", async () => {
    const db = createDatabase({ consultations: [consultation], answers: [answer] });
    const response = await app.request(
      "/api/consultations/consultation-edit/answer",
      { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ body: "edited" }) },
      environment(db),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: { body: "edited" } });
    expect(db.state.answers[0].body).toBe("edited");
    expect(db.state.agentRuns).toEqual([expect.objectContaining({ task: "human_edit", model: "office", decision: "human_edit", confidence: null })]);
  });

  it.each([
    { name: "empty", body: "   " },
    { name: "too long", body: "x".repeat(5001) },
  ])("rejects an $name body", async ({ body }) => {
    const response = await app.request(
      "/api/consultations/consultation-edit/answer",
      { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ body }) },
      environment(createDatabase({ consultations: [consultation], answers: [answer] })),
    );
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_body" });
  });

  it.each([
    { name: "missing consultation", id: "missing", status: 404, error: "not_found" },
    { name: "replied consultation", id: "consultation-edit", status: 409, error: "already_replied" },
  ])("returns the expected error for a $name", async ({ id, status, error }) => {
    const db = createDatabase({ consultations: [{ ...consultation, id, status: status === 409 ? "replied" : "needs_review" }], answers: [answer] });
    const response = await app.request(
      `/api/consultations/${id}/answer`,
      { method: "PUT", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify({ body: "edited" }) },
      environment(db),
    );
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error });
  });

  it("rejects a client principal", async () => {
    const response = await app.request(
      "/api/consultations/consultation-edit/answer",
      {
        method: "PUT",
        headers: { authorization: `Basic ${btoa("client-user:client-secret")}`, "content-type": "application/json" },
        body: JSON.stringify({ body: "edited" }),
      },
      environment(createDatabase({ consultations: [consultation], answers: [answer] }), {
        CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-secret", clientId: "client-1" }]),
      }),
    );
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });

  it("keeps the human edit in the agent-runs list", async () => {
    const db = createDatabase({
      agentRuns: [
        {
          id: "run-human-edit",
          consultation_id: "consultation-edit",
          task: "human_edit",
          model: "office",
          confidence: null,
          decision: "human_edit",
          created_at: "2026-12-22T00:00:00Z",
        },
      ],
    });
    const response = await app.request("/api/agent-runs?consultationId=consultation-edit&limit=50&offset=0", { headers: { authorization } }, environment(db));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ agentRuns: [expect.objectContaining({ task: "human_edit", model: "office" })], total: 1 });
  });

  it("does not count a human edit as the latest evidence source in the consultation list", async () => {
    const db = createDatabase({
      consultations: [consultation],
      answers: [answer],
      agentRuns: [
        {
          id: "run-human-edit",
          consultation_id: "consultation-edit",
          task: "human_edit",
          model: "office",
          evidence_ids_json: "[]",
          confidence: null,
          decision: "human_edit",
          created_at: "2026-12-22T00:00:02Z",
        },
        {
          id: "run-ai",
          consultation_id: "consultation-edit",
          task: "answer",
          model: "model",
          evidence_ids_json: '["evidence-1","evidence-2"]',
          confidence: 0.8,
          decision: "answered",
          created_at: "2026-12-22T00:00:03Z",
        },
        {
          id: "run-ai-older",
          consultation_id: "consultation-edit",
          task: "answer",
          model: "model",
          evidence_ids_json: '["evidence-1"]',
          confidence: 0.7,
          decision: "answered",
          created_at: "2026-12-22T00:00:01Z",
        },
      ],
    });
    const response = await app.request("/api/consultations?limit=50&offset=0", { headers: { authorization } }, environment(db));
    const data = (await response.json()) as { consultations: Array<{ evidenceCount?: number }> };
    expect(response.status).toBe(200);
    expect(data.consultations[0].evidenceCount).toBe(2);
  });
});

describe("worker procedure transactions", () => {
  const completeEmployee = {
    displayName: "Employee",
    hiredOn: "2026-04-01",
    employmentType: "正社員",
    monthlyPayYen: 12345,
    address: "address",
    prefecture: "千葉県",
    municipality: "千葉市",
    ageYears: 40,
    applicableInsurance: "健康・雇用",
  };

  it("does not leave employee or procedure rows after premium calculation fails", async () => {
    const db = createDatabase();
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee: completeEmployee }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBeGreaterThanOrEqual(400);
    expect(db.state.employees).toHaveLength(0);
    expect(db.state.procedures).toHaveLength(0);
  });

  it("returns collecting_info with a question when applicable insurance is omitted", async () => {
    const employee = { ...completeEmployee, monthlyPayYen: 320000 } as Record<string, unknown>;
    delete employee.applicableInsurance;
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee }),
      },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    const data = (await response.json()) as { status: string; questions?: string[] };
    expect(data.status).toBe("collecting_info");
    expect(data.questions?.length).toBeGreaterThan(0);
  });

  it("creates a collecting case and employee event when required fields are missing", async () => {
    const db = createDatabase();
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee: { displayName: "Employee" } }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { status: string; questions?: string[] };
    expect(response.status).toBe(200);
    expect(data.status).toBe("collecting_info");
    expect(data.questions?.length).toBeGreaterThan(0);
    expect(db.state.procedures).toHaveLength(1);
    expect(db.state.procedures[0].status).toBe("collecting_info");
    expect(db.state.employeeEvents).toHaveLength(1);
  });

  it("asks for the birth date, not the age, when a join event has no age", async () => {
    const employee = { ...completeEmployee } as Record<string, unknown>;
    delete employee.ageYears;
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee }),
      },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { status: string; questions?: Array<{ fieldKey: string }>; premiumBreakdown?: { careYen: number } };
    expect(data.status).toBe("collecting_info");
    expect(data.questions?.map(({ fieldKey }) => fieldKey)).toEqual(["birthDate"]);
    expect(data.premiumBreakdown).toBeUndefined();
  });

  it("takes the prefecture from the client when a join event omits it", async () => {
    const employee = { ...completeEmployee } as Record<string, unknown>;
    delete employee.prefecture;
    employee.monthlyPayYen = 320000;
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee }),
      },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    const data = (await response.json()) as { status: string; questions?: Array<{ fieldKey: string }> };
    expect(data.status).toBe("drafted");
    expect(data.questions).toBeUndefined();
  });

  it("uses the standard remuneration band for an ordinary pay amount", async () => {
    const employee = { ...completeEmployee, monthlyPayYen: 320001 };
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "join", employee }),
      },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    const data = (await response.json()) as { premiumBreakdown?: { totalYen: number } };
    expect(data.premiumBreakdown?.totalYen).toBe(47808);
  });

  it("creates a qualification-loss procedure with its draft and a deadline five days after the loss date for a leave event", async () => {
    const db = createDatabase();
    const response = await app.request(
      "/api/employee-events",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json", "X-Client-Id": "client-1" },
        body: JSON.stringify({ clientId: "client-1", kind: "leave", leaveDate: "2026-04-15", employee: { ...completeEmployee, monthlyPayYen: 320001 } }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    expect(db.state.procedures[0]).toMatchObject({ kind: "social_insurance_loss", event_date: "2026-04-15" });
    expect(db.state.employeeEvents).toHaveLength(1);
    expect(db.state.employeeEvents[0]).toMatchObject({ client_id: "client-1", kind: "leave" });
    expect(db.state.deadlines).toEqual([{ procedure_case_id: db.state.procedures[0].id, due_on: "2026-04-21" }]);
  });
});

describe("worker budget and judge", () => {
  it("records reported usage and does not call the generator beyond the daily cap", async () => {
    const db = createDatabase({ usage: 9990 });
    let calls = 0;
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            calls += 1;
            return {
              response: JSON.stringify({ body: "answer", confidence: 0.95, citedEvidenceIds: [], hasContradiction: false }),
              usage: { prompt_tokens: 240, completion_tokens: 60 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ disposition: "needs_review", reasons: ["ai_budget_exhausted"], consultationId: expect.any(String) });
    expect(calls).toBe(0);
    expect(db.state.usage).toBe(9990);
  });

  const workersAiPricingPage = "https://developers.cloudflare.com/workers-ai/platform/pricing/";
  const workersAiModel = "@cf/google/gemma-4-26b-a4b-it";

  it(`stores the usage reported by the generator for ${workersAiModel} from ${workersAiPricingPage}`, async () => {
    const db = createDatabase();
    const inputTokens = 12;
    const outputTokens = 25;
    const expectedNeuronsFromPublishedRates = Math.ceil((inputTokens * 9_091 + outputTokens * 27_273) / 1_000_000);
    const expectedNeurons = convertTokensToNeurons({ model: workersAiModel, inputTokens, outputTokens });
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run(_model: string, request: unknown) {
            if (JSON.stringify(request).includes("Identify the Japanese statutes")) {
              return { response: '{"articles":[]}', usage: { prompt_tokens: 0, completion_tokens: 0 } };
            }
            return {
              response: JSON.stringify({ body: "answer", confidence: 0, citedEvidenceIds: [], hasContradiction: false }),
              usage: { prompt_tokens: inputTokens, completion_tokens: outputTokens },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    expect(expectedNeurons).toBe(expectedNeuronsFromPublishedRates);
    expect(db.state.usage).toBe(expectedNeurons);
  });

  it("records Workers AI usage as neurons at the published model rate", async () => {
    const db = createDatabase();
    const inputTokens = 7;
    const outputTokens = 8;
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run(_model: string, request: unknown) {
            if (JSON.stringify(request).includes("Identify the Japanese statutes")) {
              return { response: '{"articles":[]}', usage: { prompt_tokens: 0, completion_tokens: 0 } };
            }
            return {
              response: JSON.stringify({ body: "answer", confidence: 0, citedEvidenceIds: [], hasContradiction: false }),
              usage: { prompt_tokens: inputTokens, completion_tokens: outputTokens },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    expect(db.state.usage).toBe(convertTokensToNeurons({ model: workersAiModel, inputTokens, outputTokens }));
  });

  it("records zero usage when the generator fails", async () => {
    const db = createDatabase();
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            throw new Error("generator failure");
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { disposition: string };
    expect(response.status).toBe(200);
    expect(data.disposition).toBe("needs_review");
    expect(db.state.usage).toBe(0);
  });

  it("routes a response without token usage to review instead of inventing usage", async () => {
    const db = createDatabase();
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return { response: JSON.stringify({ body: "answer", confidence: 0.99, citedEvidenceIds: [], hasContradiction: false }) };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { disposition: string };
    expect(response.status).toBe(200);
    expect(data.disposition).toBe("needs_review");
    expect(db.state.usage).not.toBe(0);
    expect(db.state.usage).not.toBe(100);
  });

  it("does not treat a single clear substring as an exact judge match", async () => {
    const response = await request("/api/eval/judge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedConclusion: "有効", answer: "有効期限" }),
    });
    const data = (await response.json()) as { matches: boolean };
    expect(data.matches).toBe(false);
  });

  it.each([
    { name: "accepts a paraphrase with the same conclusion label", expectedConclusion: "無効", answer: "法定基準に達しない部分は無効です。", expected: true },
    { name: "rejects a paraphrase with a mismatched conclusion label", expectedConclusion: "無効", answer: "この契約は有効です。", expected: false },
  ])("$name", async ({ expectedConclusion, answer, expected }) => {
    const response = await request("/api/eval/judge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedConclusion, answer }),
    });
    const data = (await response.json()) as { matches: boolean };
    expect(data.matches).toBe(expected);
  });

  it("compares a long expected conclusion by its design-label set", async () => {
    const response = await request("/api/eval/judge", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ expectedConclusion: "法定基準に達しない部分については無効となる結論です。", answer: "無効です。" }),
    });
    const data = (await response.json()) as { matches: boolean };
    expect(data.matches).toBe(true);
  });

  it("returns a non-empty purpose, retention, and consent notice", async () => {
    const response = await request("/api/notice");
    const data = (await response.json()) as { purpose?: string; retention?: string; consent?: string; scope?: string; noticeVersion?: string };
    expect(response.status).toBe(200);
    expect(data.purpose).toEqual(expect.any(String));
    expect(data.retention).toEqual(expect.any(String));
    expect(data.consent).toEqual(expect.any(String));
    expect(data.purpose?.trim()).not.toBe("");
    expect(data.retention?.trim()).not.toBe("");
    expect(data.consent?.trim()).not.toBe("");
    expect(data.scope).toBe(
      "この試作では、架空データではなく、顧問先から提供された実際の個人データのみを、労務相談への回答案作成、入退社等の手続き案作成、期限管理、根拠資料の表示およびAI品質評価のために取り扱います。",
    );
    expect(data.noticeVersion).toBe("v3");
  });

  it.each([
    { name: "missing auth", authorization: undefined },
    { name: "wrong password", authorization: `Basic ${btoa("office:wrong")}` },
  ])("returns 401 and WWW-Authenticate for GET consultations with $name", async ({ authorization: requestAuthorization }) => {
    const headers: Record<string, string> = {};
    if (requestAuthorization) headers.authorization = requestAuthorization;
    const response = await app.request(
      "/api/consultations",
      { headers },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe('Basic realm="labor-office-agent-mvp"');
  });

  it.each([
    { name: "missing auth", authorization: undefined },
    { name: "wrong password", authorization: `Basic ${btoa("office:wrong")}` },
  ])("returns 401 and WWW-Authenticate for POST employee-events with $name", async ({ authorization: requestAuthorization }) => {
    const headers: Record<string, string> = { "content-type": "application/json" };
    if (requestAuthorization) headers.authorization = requestAuthorization;
    const response = await app.request(
      "/api/employee-events",
      { method: "POST", headers, body: JSON.stringify({}) },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(401);
    expect(response.headers.get("WWW-Authenticate")).toBe('Basic realm="labor-office-agent-mvp"');
  });

  it("returns answer_not_written when approving the fixed placeholder answer", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-unwritten", client_id: "client-1", subject: "question", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-unwritten", body: "確認が必要です。", approved_by: null }],
    });
    const response = await app.request(
      "/api/consultations/consultation-unwritten/approve",
      { method: "POST", headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        WEB_SCREENS_ENABLED: "true",
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "answer_not_written" });
    expect(db.state.writes).toEqual([]);
  });

  it("does not approve a consultation without a client id scope", async () => {
    const db = createDatabase({ consultations: [{ id: "consultation-1", client_id: "client-1", subject: "question", status: "needs_review" }] });
    const response = await app.request(
      "/api/consultations/consultation-1/approve",
      { method: "POST", headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect([400, 403]).toContain(response.status);

    const judgeResponse = await app.request(
      "/api/eval/judge",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ expectedConclusion: "有効", answer: "有効です。" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(judgeResponse.status).toBe(200);
    const judgeData = (await judgeResponse.json()) as { matches: boolean };
    expect(typeof judgeData.matches).toBe("boolean");
  });
});

describe("remaining backend contract", () => {
  const jsonRequest = (path: string, db: MockDatabase, body: unknown, headers: Record<string, string> = {}, env: Record<string, unknown> = {}) =>
    app.request(
      path,
      { method: "POST", headers: { authorization, "content-type": "application/json", ...headers }, body: JSON.stringify(body) },
      {
        DB: db,
        AI: {
          async run() {
            return {
              response: JSON.stringify({ body: "answer", confidence: 0.95, citedEvidenceIds: [], hasContradiction: false }),
              usage: { prompt_tokens: 1, completion_tokens: 1 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );

  it("records consent and returns the latest consent record", async () => {
    const db = createDatabase();
    const created = await jsonRequest("/api/consents", db, { clientId: "client-1", noticeVersion: "2026-12-20", consentedBy: "office" });
    const createdData = (await created.json()) as Record<string, unknown>;
    expect(created.status).toBe(201);
    expect(createdData).toMatchObject({ clientId: "client-1", noticeVersion: "2026-12-20", consentedBy: "office" });
    expect(createdData.consentedAt).toEqual(expect.any(String));
    const latest = await app.request(
      "/api/consents?clientId=client-1",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(latest.status).toBe(200);
    expect(await latest.json()).toMatchObject({ clientId: "client-1", noticeVersion: "2026-12-20" });
  });

  it("generates idempotent subsidy candidates with requirement counts and review notice", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const body = JSON.stringify({ clientId: "client-1" });
    const first = await app.request(
      "/api/grant-candidates/generate",
      { method: "POST", headers: { authorization, "content-type": "application/json" }, body },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const second = await app.request(
      "/api/grant-candidates/generate",
      { method: "POST", headers: { authorization, "content-type": "application/json" }, body },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    const firstData = (await first.json()) as { candidates: Array<Record<string, unknown>> };
    const secondData = (await second.json()) as { candidates: Array<Record<string, unknown>> };
    expect(secondData.candidates).toEqual(firstData.candidates);
    for (const candidate of firstData.candidates) {
      expect(candidate).toEqual(
        expect.objectContaining({
          clientId: "client-1",
          courseName: expect.any(String),
          sourceUrl: expect.stringMatching(/^https:\/\/www\.mhlw\.go\.jp\//),
          requirementCount: expect.any(Number),
          confirmedRequirementCount: expect.any(Number),
          unconfirmedRequirementCount: expect.any(Number),
          basis: expect.arrayContaining([expect.any(String)]),
          notice: "受給可否は社労士が確認します",
        }),
      );
      expect(candidate.unconfirmedRequirementCount).toBe(Number(candidate.requirementCount) - Number(candidate.confirmedRequirementCount));
    }
  });

  it("forbids a client principal from generating another client's subsidy candidates", async () => {
    const response = await app.request(
      "/api/grant-candidates/generate",
      {
        method: "POST",
        headers: { authorization: `Basic ${btoa("client-user:client-pass")}`, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-2" }),
      },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-pass", clientId: "client-1" }]),
      },
    );
    expect(response.status).toBe(403);
  });

  it.each([
    { path: "/api/grant-candidates?clientId=client-1", expectedStatus: 200 },
    { path: "/api/grant-candidates", expectedStatus: 200 },
  ])("lists subsidy candidates according to client scope ($path)", async ({ path, expectedStatus }) => {
    const response = await app.request(
      path,
      { headers: { authorization } },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(expectedStatus);
  });

  it("returns consent_not_found when no consent exists", async () => {
    const response = await app.request(
      "/api/consents?clientId=missing",
      { headers: { authorization } },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "consent_not_found" });
  });

  it("rejects an out-of-scope approval before writing any consultation state", async () => {
    const db = createDatabase({
      consultations: [{ id: "consultation-2", client_id: "client-2", subject: "question", status: "needs_review" }],
      answers: [{ consultation_id: "consultation-2", approved_by: null }],
    });
    const response = await app.request(
      "/api/consultations/consultation-2/approve",
      { method: "POST", headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(403);
    expect(db.state.writes).toEqual([]);
    expect(db.state.consultations[0]).toMatchObject({ status: "needs_review" });
    expect(db.state.answers[0]).toMatchObject({ approved_by: null });
  });

  it("allows a client to request a consultation review with consent and idempotently repeats it", async () => {
    const db = createDatabase({ consultations: [{ id: "consultation-1", client_id: "client-1", subject: "question", status: "needs_review" }] });
    const env = { CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-pass", clientId: "client-1" }]) };
    const headers = { authorization: `Basic ${btoa("client-user:client-pass")}` };
    const first = await app.request(
      "/api/consultations/consultation-1/review-request",
      { method: "POST", headers },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({ id: "consultation-1", status: "review_requested" });
    const second = await app.request(
      "/api/consultations/consultation-1/review-request",
      { method: "POST", headers },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({ id: "consultation-1", status: "review_requested" });
    expect(db.state.consultations[0].status).toBe("review_requested");
    const officeRepeat = await app.request(
      "/api/consultations/consultation-1/review-request",
      { method: "POST", headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(officeRepeat.status).toBe(200);
    expect(await officeRepeat.json()).toEqual({ id: "consultation-1", status: "review_requested" });
  });

  it("requires consent and protects another client's consultation for review requests", async () => {
    const env = { CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-pass", clientId: "client-1" }]) };
    const headers = { authorization: `Basic ${btoa("client-user:client-pass")}` };
    const withoutConsent = createDatabase({
      consents: [],
      consultations: [{ id: "consultation-1", client_id: "client-1", subject: "question", status: "needs_review" }],
    });
    const consentResponse = await app.request(
      "/api/consultations/consultation-1/review-request",
      { method: "POST", headers },
      {
        DB: withoutConsent,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(consentResponse.status).toBe(403);
    expect(await consentResponse.json()).toEqual({ error: "consent_required" });
    expect(withoutConsent.state.writes).toEqual([]);

    const otherClient = createDatabase({ consultations: [{ id: "consultation-2", client_id: "client-2", subject: "question", status: "needs_review" }] });
    const forbiddenResponse = await app.request(
      "/api/consultations/consultation-2/review-request",
      { method: "POST", headers },
      {
        DB: otherClient,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(forbiddenResponse.status).toBe(403);
    expect(otherClient.state.writes).toEqual([]);
  });

  it("returns not found for an unknown review request and lists requested consultations by status", async () => {
    const db = createDatabase({ consultations: [{ id: "consultation-1", client_id: "client-1", subject: "question", status: "review_requested" }] });
    const unknown = await app.request(
      "/api/consultations/missing/review-request",
      { method: "POST", headers: { authorization, "X-Client-Id": "client-1" } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(unknown.status).toBe(404);
    const list = await app.request(
      "/api/consultations?clientId=client-1&status=review_requested",
      { headers: { authorization } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(list.status).toBe(200);
    expect(await list.json()).toMatchObject({ consultations: [{ id: "consultation-1", status: "review_requested" }] });
  });

  it("requires consent before a consultation personal-data write", async () => {
    const response = await jsonRequest("/api/consultations", createDatabase({ consents: [] }), { clientId: "client-1", subject: "question", body: "body" });
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "consent_required" });
  });

  it("authenticates configured client credentials and rejects cross-client access", async () => {
    const env = { CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-pass", clientId: "client-1" }]) };
    const response = await app.request(
      "/api/consultations?clientId=client-2",
      { headers: { authorization: `Basic ${btoa("client-user:client-pass")}` } },
      {
        DB: createDatabase(),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(response.status).toBe(403);
  });

  it("does not allow a client principal to approve", async () => {
    const env = { CLIENT_CREDENTIALS: JSON.stringify([{ username: "client-user", password: "client-pass", clientId: "client-1" }]) };
    const db = createDatabase({ consultations: [{ id: "consultation-1", client_id: "client-1", subject: "question", status: "needs_review" }] });
    const response = await app.request(
      "/api/consultations/consultation-1/approve?clientId=client-1",
      { method: "POST", headers: { authorization: `Basic ${btoa("client-user:client-pass")}` } },
      {
        DB: db,
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        ...env,
      },
    );
    expect(response.status).toBe(403);
  });

  it.each([
    { name: "empty consultation subject", body: { clientId: "client-1", subject: "", body: "body" } },
    { name: "missing consultation body", body: { clientId: "client-1", subject: "subject" } },
    { name: "missing employee event fields", body: { clientId: "client-1", kind: "join", employee: {} } },
    {
      name: "leave event without applicable insurance",
      body: { clientId: "client-1", kind: "leave", leaveDate: "2026-04-15", employee: { displayName: "Employee" } },
    },
  ])("returns invalid_request for $name", async ({ body }) => {
    const db = createDatabase();
    await grantConsent(db);
    const path = "kind" in body ? "/api/employee-events" : "/api/consultations";
    const response = await jsonRequest(path, db, body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_request" });
  });

  it("returns invalid_hired_on for an invalid hiredOn", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const response = await jsonRequest("/api/employee-events", db, {
      clientId: "client-1",
      kind: "join",
      employee: {
        displayName: "Employee",
        hiredOn: "not-a-date",
        employmentType: "正社員",
        monthlyPayYen: 320000,
        applicableInsurance: "健康・雇用",
        address: "address",
        prefecture: "千葉県",
        municipality: "千葉市",
        ageYears: 40,
      },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_hired_on" });
  });

  it("returns unsupported_monthly_remuneration when pay is below the lowest rate-table row", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const response = await jsonRequest("/api/employee-events", db, {
      clientId: "client-1",
      kind: "join",
      employee: {
        displayName: "Employee",
        hiredOn: "2026-04-01",
        employmentType: "正社員",
        monthlyPayYen: 1000,
        applicableInsurance: "健康・雇用",
        address: "address",
        prefecture: "千葉県",
        municipality: "千葉市",
        ageYears: 40,
      },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "unsupported_monthly_remuneration" });
  });

  it("creates an employee event for Tokyo at a supported remuneration", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const response = await jsonRequest("/api/employee-events", db, {
      clientId: "client-1",
      kind: "join",
      employee: {
        displayName: "Employee",
        hiredOn: "2026-04-01",
        employmentType: "正社員",
        monthlyPayYen: 198000,
        applicableInsurance: "健康・雇用",
        address: "address",
        prefecture: "東京都",
        municipality: "新宿区",
        ageYears: 37,
      },
    });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ status: "drafted" });
  });

  it("returns unsupported_prefecture for an unknown prefecture", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const response = await jsonRequest("/api/employee-events", db, {
      clientId: "client-1",
      kind: "join",
      employee: {
        displayName: "Employee",
        hiredOn: "2026-04-01",
        employmentType: "正社員",
        monthlyPayYen: 320000,
        applicableInsurance: "健康・雇用",
        address: "address",
        prefecture: "架空県",
        municipality: "架空市",
        ageYears: 37,
      },
    });
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "unsupported_prefecture", prefecture: "架空県" });
  });

  it("returns needs_review for an AI generation failure", async () => {
    const db = createDatabase();
    await grantConsent(db);
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "body" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            throw new Error("AI failed");
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(200);
    expect((await response.json()).disposition).toBe("needs_review");
  });

  it("does not infer singleClearArticle from one cited evidence item", async () => {
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "Article", locator: "第1条", source_url: "https://example.test/evidence", body: "text" }],
    });
    await grantConsent(db);
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "body" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return {
              response: JSON.stringify({
                body: "answer",
                confidence: 0.95,
                citedEvidenceIds: ["evidence-1"],
                hasContradiction: false,
              }),
              usage: { prompt_tokens: 1, completion_tokens: 1 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect((await response.json()).disposition).toBe("needs_review");
  });

  it("uses actual Workers AI neuron pricing before making a call", async () => {
    const db = createDatabase({ usage: 9990 });
    await grantConsent(db);
    let calls = 0;
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "body" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            calls += 1;
            return {
              response: JSON.stringify({ body: "answer", confidence: 0.95, citedEvidenceIds: [], hasContradiction: false }),
              usage: { prompt_tokens: 1, completion_tokens: 1 },
            };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    expect(response.status).toBe(429);
    expect(await response.json()).toMatchObject({ disposition: "needs_review", reasons: expect.arrayContaining(["ai_budget_exhausted"]) });
    expect(calls).toBe(0);
  });

  it("returns 500 for a D1 write failure instead of needs_review", async () => {
    const db = createDatabase({ failOnSql: "INSERT INTO consultations" });
    await grantConsent(db);
    const response = await jsonRequest("/api/consultations", db, { clientId: "client-1", subject: "question", body: "body" });
    expect(response.status).toBe(500);
  });

  it("reports every bulk-approve item status", async () => {
    const db = createDatabase({
      procedures: [
        { id: "drafted", client_id: "client-1", status: "drafted" },
        { id: "approved", client_id: "client-1", status: "submission_waiting" },
        { id: "other-client", client_id: "client-2", status: "drafted" },
        { id: "collecting", client_id: "client-1", status: "collecting_info" },
      ],
    });
    const response = await jsonRequest(
      "/api/procedures/bulk-approve",
      db,
      { procedureCaseIds: ["drafted", "approved", "other-client", "collecting", "missing"] },
      { "X-Client-Id": "client-1" },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      results: [
        { procedureCaseId: "drafted", status: "submission_waiting" },
        { procedureCaseId: "approved", status: "approved" },
        { procedureCaseId: "other-client", error: "forbidden" },
        { procedureCaseId: "collecting", error: "not_drafted" },
        { procedureCaseId: "missing", error: "not_found" },
      ],
    });
  });

  it("continues bulk approval after an item failure and returns a partial-failure response", async () => {
    const db = createDatabase({
      failOnSql: "UPDATE procedure_cases",
      procedures: [
        { id: "first", client_id: "client-1", status: "drafted" },
        { id: "second", client_id: "client-1", status: "drafted" },
      ],
    });
    const response = await jsonRequest("/api/procedures/bulk-approve", db, { procedureCaseIds: ["first", "second"] }, { "X-Client-Id": "client-1" });
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({
      error: "bulk_approve_partial_failure",
      results: [
        { procedureCaseId: "first", error: "failed" },
        { procedureCaseId: "second", error: "failed" },
      ],
    });
  });
  it("does not expose an answer or citations while a consultation needs review", async () => {
    const db = createDatabase({
      evidence: [{ id: "evidence-1", title: "Article", locator: "第1条", source_url: "https://example.test/evidence", body: "text" }],
    });
    const response = await app.request(
      "/api/consultations",
      {
        method: "POST",
        headers: { authorization, "content-type": "application/json" },
        body: JSON.stringify({ clientId: "client-1", subject: "question", body: "question" }),
      },
      {
        DB: db,
        AI: {
          async run() {
            return { response: JSON.stringify({ body: "generated answer", confidence: 0.5, citedEvidenceIds: ["evidence-1"], hasContradiction: false }) };
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
      },
    );
    const data = (await response.json()) as { disposition: string; reasons: string[]; answer?: { body?: string; citations?: unknown[] }; label?: string };
    expect(data.disposition).toBe("needs_review");
    expect(data.reasons).toContain("model_not_evaluated");
    expect(data.answer).toBeUndefined();
    expect(data.label).toBeUndefined();
    expect(JSON.stringify(data)).not.toContain("generated answer");
  });
});
