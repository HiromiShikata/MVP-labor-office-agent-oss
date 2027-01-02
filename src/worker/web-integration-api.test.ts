import { describe, expect, it } from "vitest";
import app from "./index";

const officeAuthorization = `Basic ${btoa("office:secret")}`;
const clientAuthorization = `Basic ${btoa("client:client-secret")}`;

type Rows = Record<string, Array<Record<string, unknown>>>;

function database(rows: Rows, writes = { count: 0 }): D1Database {
  return {
    prepare(sql: string) {
      let values: unknown[] = [];
      const statement = {
        bind(...parameters: unknown[]) {
          values = parameters;
          return statement;
        },
        async all() {
          const table = Object.keys(rows).find((name) => sql.includes(name));
          return { results: rows[table ?? ""] ?? [] };
        },
        async first() {
          const table = Object.keys(rows).find((name) => sql.includes(name));
          return (rows[table ?? ""] ?? []).find((row) => row.id === values[0]) ?? null;
        },
        async run() {
          writes.count += 1;
          return { success: true, meta: {} };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
}

function request(path: string, rows: Rows, authorization: string | null = officeAuthorization) {
  return app.request(
    path,
    { headers: authorization ? { authorization } : {} },
    {
      DB: database(rows),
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

describe("real Worker web contracts", () => {
  it.each([
    {
      path: "/api/clients",
      body: { name: "Alpha", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" },
      rows: { procedures: [] },
    },
    {
      path: "/api/procedures/procedure-1/answer",
      body: { answers: { employmentType: "正社員" } },
      rows: {
        procedures: [
          {
            id: "procedure-1",
            client_id: "client-1",
            employee_id: null,
            kind: "社会保険",
            status: "collecting_info",
            event_date: null,
            created_at: "2026-12-20T00:00:00Z",
          },
        ],
      },
    },
  ])("rejects anonymous contract writes to $path without touching the database", async ({ path, body, rows }) => {
    const writes = { count: 0 };
    const response = await app.request(
      path,
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) },
      {
        DB: database(rows, writes),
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
    expect(response.status).toBe(401);
    expect(writes.count).toBe(0);
  });

  it("rejects a contract write with a wrong password before touching the database", async () => {
    const writes = { count: 0 };
    const response = await app.request(
      "/api/clients",
      {
        method: "POST",
        headers: { authorization: `Basic ${btoa("office:wrong")}`, "content-type": "application/json" },
        body: JSON.stringify({ name: "Alpha", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" }),
      },
      {
        DB: database({}, writes),
        AI: {
          async run() {
            return {};
          },
        },
        BASIC_AUTH_USERNAME: "office",
        BASIC_AUTH_PASSWORD: "secret",
        CLIENT_CREDENTIALS: "[]",
      },
    );
    expect(response.status).toBe(401);
    expect(writes.count).toBe(0);
  });

  it("lists all clients for the office without a client selector and keeps client scoping", async () => {
    const rows = {
      consultations: [
        { id: "consultation-1", client_id: "client-1", subject: "Leave", status: "new", created_at: "2026-12-20T00:00:00Z", reasons_json: "[]" },
        { id: "consultation-2", client_id: "client-2", subject: "Pay", status: "new", created_at: "2026-12-19T00:00:00Z", reasons_json: "[]" },
      ],
      clients: [
        { id: "client-1", name: "Alpha" },
        { id: "client-2", name: "Beta" },
      ],
    };
    const office = await request("/api/consultations?limit=50&offset=0", rows);
    expect(office.status).toBe(200);
    expect(await office.json()).toMatchObject({
      consultations: [
        expect.objectContaining({ id: "consultation-1", clientId: "client-1", clientName: "Alpha" }),
        expect.objectContaining({ id: "consultation-2", clientId: "client-2", clientName: "Beta" }),
      ],
    });
    const client = await request("/api/consultations?limit=50&offset=0", rows, clientAuthorization);
    expect(client.status).toBe(200);
    expect((await client.json()).consultations).toEqual([expect.objectContaining({ clientId: "client-1" })]);
  });

  it.each([
    { authorization: officeAuthorization, expected: { role: "office", clientId: null } },
    { authorization: clientAuthorization, expected: { role: "client", clientId: "client-1" } },
  ])("returns the authenticated principal from /api/me", async ({ authorization, expected }) => {
    const response = await request("/api/me", {}, authorization);
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual(expected);
  });

  it("lists reference grant courses with the clients pagination shape", async () => {
    const response = await request("/api/grant-courses?q=%E3%82%AD%E3%83%A3%E3%83%AA%E3%82%A2&limit=1&offset=0", {
      grant_courses: [{ id: "course-1", name: "キャリアアップ助成金", source_url: "https://example.test/course" }],
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ grantCourses: [expect.objectContaining({ id: "course-1", name: "キャリアアップ助成金" })], total: 1 });
  });

  it("returns no grant courses when the search term matches none", async () => {
    const response = await request("/api/grant-courses?q=%E5%AD%98%E5%9C%A8%E3%81%97%E3%81%AA%E3%81%84&limit=10&offset=0", {
      grant_courses: [{ id: "course-1", name: "キャリアアップ助成金", source_url: "https://example.test/course" }],
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ grantCourses: [], total: 0 });
  });

  it("returns the consultation question and answer draft evidence in detail", async () => {
    const response = await request("/api/consultations/consultation-1?clientId=client-1", {
      consultations: [
        { id: "consultation-1", client_id: "client-1", subject: "Leave", question: "How many days?", status: "needs_review", reason: "low_confidence" },
      ],
      answers: [{ consultation_id: "consultation-1", body: "Five days", confidence: 0.78, cited_evidence_ids: '["evidence-1"]' }],
      evidence: [{ id: "evidence-1", title: "労働基準法", locator: "第39条", source_url: "https://laws.e-gov.go.jp/article/322AC0000000049" }],
    });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toMatchObject({
      consultation: {
        question: "How many days?",
        answer: { body: "Five days", citations: [expect.objectContaining({ evidenceId: "evidence-1" })] },
        status: "needs_review",
        reasons: ["low_confidence"],
      },
    });
  });
});
