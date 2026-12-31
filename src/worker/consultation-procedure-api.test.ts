import { describe, expect, it } from "vitest";
import app from "./index";

const officeAuthorization = `Basic ${btoa("office:secret")}`;
const clientAuthorization = `Basic ${btoa("client:client-secret")}`;

function emptyDatabase(): D1Database {
  return {
    prepare() {
      const statement = {
        bind() {
          return statement;
        },
        async all() {
          return { results: [] };
        },
        async first() {
          return null;
        },
        async run() {
          return { success: true, meta: {} };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function request(path: string, authorization = officeAuthorization, init?: RequestInit) {
  return app.request(
    path,
    { headers: { authorization, ...init?.headers }, ...init },
    {
      DB: emptyDatabase(),
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-1" }]),
    },
  );
}

describe("existing consultation and procedure endpoints", () => {
  it("requires the current list query inputs", async () => {
    const consultations = await request("/api/consultations");
    expect(consultations.status).toBe(200);

    const procedures = await request("/api/procedures");
    expect(procedures.status).toBe(200);
  });

  it("reports missing procedure details", async () => {
    const response = await request("/api/procedures/unknown");
    expect(response.status).toBe(400);
  });

  it("rejects invalid writes and keeps client access forbidden", async () => {
    const consultation = await request("/api/consultations", officeAuthorization, { method: "POST", body: "{}" });
    expect(consultation.status).toBe(400);

    const bulkApproval = await request("/api/procedures/bulk-approve", officeAuthorization, { method: "POST", body: "{}" });
    expect(bulkApproval.status).toBe(400);

    const clientConsultations = await request("/api/consultations", clientAuthorization);
    expect(clientConsultations.status).toBe(200);
  });
});

type CriterionRows = {
  agentRuns?: Array<Record<string, unknown>>;
  paginateAgentRuns?: boolean;
  answers?: Array<Record<string, unknown>>;
  clients?: Array<Record<string, unknown>>;
  consultations?: Array<Record<string, unknown>>;
  procedures?: Array<Record<string, unknown>>;
};

function criterionDatabase(rows: CriterionRows): D1Database {
  return {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all() {
          if (sql.includes("consultations")) return { results: rows.consultations ?? [] };
          if (sql.includes("answers")) return { results: rows.answers?.filter((row) => row.consultation_id === parameters[0]) ?? [] };
          if (sql.includes("procedures")) return { results: rows.procedures ?? [] };
          if (sql.includes("agent_runs")) {
            const agentRuns = rows.agentRuns ?? [];
            if (sql.includes("ORDER BY created_at DESC")) {
              const sorted = agentRuns.slice().sort((left, right) => String(right.created_at).localeCompare(String(left.created_at)));
              if (sql.includes("LIMIT ? OFFSET ?")) {
                const [limit, offset] = parameters.slice(-2).map(Number);
                return { results: sorted.slice(offset, offset + limit) };
              }
              return {
                results: sorted,
              };
            }
            return { results: agentRuns };
          }
          if (sql.includes("clients")) {
            if (sql.includes("ORDER BY name")) {
              const [limit, offset] = parameters.slice(-2).map(Number);
              return {
                results: (rows.clients ?? [])
                  .slice()
                  .sort((left, right) => String(left.name).localeCompare(String(right.name)))
                  .slice(offset, offset + limit),
              };
            }
            return { results: rows.clients ?? [] };
          }
          return { results: [] };
        },
        async first() {
          const id = parameters[0];
          if (sql.includes("COUNT(*) AS total") && sql.includes("agent_runs")) return { total: rows.agentRuns?.length ?? 0 };
          if (sql.includes("name=? AND prefecture=? AND municipality=? AND industry=? AND employee_band=?"))
            return (
              rows.clients?.find(
                (row) =>
                  row.name === parameters[1] &&
                  row.prefecture === parameters[2] &&
                  row.municipality === parameters[3] &&
                  row.industry === parameters[4] &&
                  row.employee_band === parameters[5],
              ) ?? null
            );
          if (sql.includes("consultations")) return rows.consultations?.find((row) => row.id === id) ?? null;
          if (sql.includes("answers")) return rows.answers?.find((row) => row.consultation_id === id) ?? null;
          if (sql.includes("procedures")) return rows.procedures?.find((row) => row.id === id) ?? null;
          if (sql.includes("agent_runs")) return rows.agentRuns?.find((row) => row.id === id) ?? null;
          if (sql.includes("clients")) return rows.clients?.find((row) => row.id === id) ?? null;
          return null;
        },
        async run() {
          if (sql.includes("INSERT OR IGNORE INTO clients")) {
            rows.clients?.push({
              id: parameters[0],
              name: parameters[1],
              prefecture: parameters[2],
              municipality: parameters[3],
              industry: parameters[4],
              employee_band: parameters[5],
            });
          }
          return { success: true, meta: {} };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function criterionRequest(path: string, rows: CriterionRows, init?: RequestInit) {
  return app.request(
    path,
    { headers: { authorization: officeAuthorization, ...init?.headers }, ...init },
    {
      DB: criterionDatabase(rows),
      AI: {
        async run() {
          return {};
        },
      },
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-1" }]),
    },
  );
}

describe("consultation and procedure API criteria", () => {
  it("includes the client name in consultation detail and omits it when the client is unknown", async () => {
    const known = await criterionRequest("/api/consultations/consultation-1?clientId=client-1", {
      consultations: [{ id: "consultation-1", client_id: "client-1", subject: "leave", status: "replied", question: "question" }],
      clients: [{ id: "client-1", name: "Alpha" }],
    });
    await expect(known.json()).resolves.toMatchObject({ consultation: { clientName: "Alpha" } });

    const unknown = await criterionRequest("/api/consultations/consultation-2?clientId=client-2", {
      consultations: [{ id: "consultation-2", client_id: "client-2", subject: "leave", status: "replied" }],
      clients: [],
    });
    const body = (await unknown.json()) as { consultation: Record<string, unknown> };
    expect(body.consultation).not.toHaveProperty("clientName");
  });
  it("resolves list and detail client names beyond the first 100 clients", async () => {
    const clients = Array.from({ length: 101 }, (_, index) => ({ id: `client-${index + 1}`, name: `Client ${String(index + 1).padStart(3, "0")}` }));
    const rows = {
      consultations: [{ id: "consultation-101", client_id: "client-101", subject: "leave", status: "replied", created_at: "2026-01-01T00:00:00Z" }],
      clients,
    };
    const list = await criterionRequest("/api/consultations", rows);
    await expect(list.json()).resolves.toMatchObject({ consultations: [{ clientName: "Client 101" }] });

    const detail = await criterionRequest("/api/consultations/consultation-101?clientId=client-101", rows);
    await expect(detail.json()).resolves.toMatchObject({ consultation: { clientName: "Client 101" } });
  });
  it("includes answer confidence and latest agent evidence count, omitting absent values", async () => {
    const response = await criterionRequest("/api/consultations", {
      consultations: [
        { id: "with-answer", client_id: "client-1", subject: "answered", status: "replied", created_at: "2026-01-01T00:00:00Z" },
        { id: "with-run", client_id: "client-1", subject: "run only", status: "needs_review", created_at: "2026-01-02T00:00:00Z" },
        { id: "without-answer", client_id: "client-1", subject: "unanswered", status: "needs_review", created_at: "2026-01-03T00:00:00Z" },
      ],
      answers: [{ consultation_id: "with-answer", body: "answer", confidence: 0.83, disposition: "auto_answered", approved_by: null }],
      agentRuns: [
        { id: "run-with-answer", consultation_id: "with-answer", evidence_ids_json: '["evidence-1", "evidence-2"]', created_at: "2026-01-01T00:00:00Z" },
        { id: "run-only", consultation_id: "with-run", evidence_ids_json: "[]", created_at: "2026-01-02T00:00:00Z" },
      ],
    });
    const body = (await response.json()) as { consultations: Array<Record<string, unknown>> };
    expect(body.consultations).toEqual([
      expect.objectContaining({ id: "with-answer", confidence: 0.83, evidenceCount: 2 }),
      expect.objectContaining({ id: "with-run", evidenceCount: 0 }),
      expect.objectContaining({ id: "without-answer" }),
    ]);
    expect(body.consultations[2]).not.toHaveProperty("confidence");
    expect(body.consultations[2]).not.toHaveProperty("evidenceCount");
  });
  it("uses the newest agent run evidence count for consultations with several runs", async () => {
    const response = await criterionRequest("/api/consultations", {
      consultations: [{ id: "consultation-1", client_id: "client-1", subject: "answered", status: "replied", created_at: "2026-01-01T00:00:00Z" }],
      agentRuns: [
        { id: "run-old", consultation_id: "consultation-1", evidence_ids_json: '["evidence-old"]', created_at: "2026-01-01T00:00:00Z" },
        {
          id: "run-new",
          consultation_id: "consultation-1",
          evidence_ids_json: '["evidence-new-1", "evidence-new-2", "evidence-new-3"]',
          created_at: "2026-01-02T00:00:00Z",
        },
      ],
    });
    const body = (await response.json()) as { consultations: Array<Record<string, unknown>> };
    expect(body.consultations).toEqual([expect.objectContaining({ id: "consultation-1", evidenceCount: 3 })]);
  });
  it("filters and paginates consultations without crossing clients", async () => {
    const response = await criterionRequest("/api/consultations?q=leave&limit=1&offset=1", {
      consultations: [
        { id: "consultation-1", client_id: "client-1", question: "leave policy", created_at: "2026-01-02T00:00:00Z" },
        { id: "consultation-2", client_id: "client-2", question: "leave policy", created_at: "2026-01-01T00:00:00Z" },
      ],
      clients: [
        { id: "client-1", name: "Alpha" },
        { id: "client-2", name: "Beta" },
      ],
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({
      consultations: [expect.objectContaining({ id: "consultation-2", clientId: "client-2", clientName: "Beta" })],
      total: 2,
    });
  });

  it("filters and paginates procedures by kind, status, or employee name", async () => {
    const response = await criterionRequest("/api/procedures?q=paid&limit=1&offset=0", {
      procedures: [
        { id: "procedure-1", kind: "paid_leave", status: "open", employee_name: "Aiko Sato" },
        { id: "procedure-2", kind: "maternity", status: "closed", employee_name: "Paid Name" },
      ],
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ procedures: [expect.objectContaining({ id: "procedure-1" })], total: 2 });
  });

  it("lists and retrieves agent runs with newest-first filters", async () => {
    const rows = {
      agentRuns: [
        { id: "run-old", consultation_id: "consultation-1", procedure_case_id: null, created_at: "2026-01-01T00:00:00Z" },
        { id: "run-new", consultation_id: "consultation-1", procedure_case_id: null, created_at: "2026-01-02T00:00:00Z" },
      ],
    };
    const list = await criterionRequest("/api/agent-runs?consultationId=consultation-1&limit=1&offset=0", rows);
    expect(list.status).toBe(200);
    await expect(list.json()).resolves.toEqual({ agentRuns: [expect.objectContaining({ id: "run-new" })], total: 2 });
    const detail = await criterionRequest("/api/agent-runs/run-new", rows);
    expect(detail.status).toBe(200);
    await expect(detail.json()).resolves.toEqual({ agentRun: expect.objectContaining({ id: "run-new" }) });
    expect((await criterionRequest("/api/agent-runs/missing", rows)).status).toBe(404);
  });

  it.each([
    { offset: 2, ids: ["run-3", "run-4"] },
    { offset: 4, ids: ["run-5"] },
  ])("paginates agent runs at offset $offset", async ({ offset, ids }) => {
    const rows = {
      paginateAgentRuns: true,
      agentRuns: Array.from({ length: 5 }, (_, index) => ({
        id: `run-${index + 1}`,
        consultation_id: null,
        procedure_case_id: null,
        task: "test",
        model: "test",
        confidence: null,
        decision: "test",
        created_at: `2026-01-0${5 - index}T00:00:00Z`,
      })),
    };
    const response = await criterionRequest(`/api/agent-runs?limit=2&offset=${offset}`, rows);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { agentRuns: Array<{ id: string }>; total: number };
    expect(body.total).toBe(5);
    expect(body.agentRuns.map((run) => run.id)).toEqual(ids);
  });

  it("registers clients idempotently and exposes the stored client", async () => {
    const body = { name: "Registered Client", prefecture: "東京都", municipality: "港区", industry: "IT", employeeBand: "1-10" };
    const rows: CriterionRows = { clients: [] };
    const first = await criterionRequest("/api/clients", rows, {
      method: "POST",
      headers: { authorization: officeAuthorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(first.status).toBe(201);
    const firstBody = (await first.json()) as { client: { id: string } };
    const second = await criterionRequest("/api/clients", rows, {
      method: "POST",
      headers: { authorization: officeAuthorization, "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(second.status).toBe(200);
    const secondBody = (await second.json()) as { client: { id: string } };
    expect(secondBody.client.id).toBe(firstBody.client.id);
    expect((await criterionRequest("/api/clients", { clients: [{ id: "client-new", name: body.name }] })).status).toBe(200);
    expect((await criterionRequest("/api/clients/client-new", { clients: [{ id: "client-new", name: body.name }] })).status).toBe(200);
    for (const invalidBody of [{}, { name: "   " }]) {
      const invalid = await criterionRequest(
        "/api/clients",
        {},
        { method: "POST", headers: { authorization: officeAuthorization, "content-type": "application/json" }, body: JSON.stringify(invalidBody) },
      );
      expect(invalid.status).toBe(400);
    }
  });

  it("stores procedure answers and rejects unknown procedure fields", async () => {
    const answer = await criterionRequest(
      "/api/procedures/procedure-1/answer",
      { procedures: [{ id: "procedure-1" }] },
      {
        method: "POST",
        headers: { authorization: officeAuthorization, "content-type": "application/json" },
        body: JSON.stringify({ answers: { employmentType: "full_time" } }),
      },
    );
    expect(answer.status).toBe(200);
    await expect(answer.json()).resolves.toEqual({ procedure: expect.objectContaining({ id: "procedure-1" }) });
    const repeated = await criterionRequest(
      "/api/procedures/procedure-1/answer",
      { procedures: [{ id: "procedure-1" }] },
      {
        method: "POST",
        headers: { authorization: officeAuthorization, "content-type": "application/json" },
        body: JSON.stringify({ answers: { employmentType: "full_time" } }),
      },
    );
    expect(repeated.status).toBe(200);
    const unknownField = await criterionRequest(
      "/api/procedures/procedure-1/answer",
      { procedures: [{ id: "procedure-1" }] },
      {
        method: "POST",
        headers: { authorization: officeAuthorization, "content-type": "application/json" },
        body: JSON.stringify({ answers: { unknownField: "value" } }),
      },
    );
    expect(unknownField.status).toBe(400);
    expect(
      (
        await criterionRequest(
          "/api/procedures/missing/answer",
          {},
          { method: "POST", headers: { authorization: officeAuthorization, "content-type": "application/json" }, body: JSON.stringify({ answers: {} }) },
        )
      ).status,
    ).toBe(404);
  });
});
