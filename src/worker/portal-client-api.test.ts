import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../migrated-database-template";
import app from "./index";

type SqlitePreparedStatement = {
  get(...parameters: unknown[]): unknown;
  all(...parameters: unknown[]): unknown[];
  run(...parameters: unknown[]): { changes: number | bigint };
};
type SqliteDatabase = {
  deserialize(image: Uint8Array): void;
  prepare(sql: string): SqlitePreparedStatement;
};
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

const officeAuthorization = `Basic ${btoa("office:secret")}`;
const clientAuthorization = `Basic ${btoa("client:client-secret")}`;

type InformationEntry = { fieldKey: string; value: string | null };
type ResponseBody = {
  noticeVersion: string;
  consultation: { answer?: unknown };
  procedure: { status: string };
  procedureCase: { status: string };
  draft: unknown;
  deadlineRule: string | null;
  information: InformationEntry[];
  employees: Array<{ displayName: string }>;
};

function createPortal() {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  const d1 = {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async first<T>() {
          return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
        },
        async all<T>() {
          return { success: true, results: database.prepare(sql).all(...parameters) as T[] };
        },
        async run() {
          const result = database.prepare(sql).run(...parameters);
          return { success: true, meta: { changes: Number(result.changes) } };
        },
      };
      return statement;
    },
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      const results = [];
      for (const statement of statements) results.push(await statement.run());
      return results;
    },
  } as unknown as D1Database;
  const insert = (sql: string, ...parameters: unknown[]) => database.prepare(sql).run(...parameters);
  for (const [clientId, name] of [
    ["client-1", "架空商事株式会社"],
    ["client-2", "架空第二商事株式会社"],
  ])
    insert(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES(?,?,?,?,?,?,?)",
      clientId,
      name,
      "東京都",
      "港区",
      "IT",
      "1-10",
      "2026-01-01T00:00:00Z",
    );
  const call = async (path: string, body?: unknown, authorization = clientAuthorization) => {
    const response = await app.request(
      path,
      {
        method: body === undefined ? "GET" : "POST",
        headers: { authorization, "content-type": "application/json" },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      {
        DB: d1,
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
    return { status: response.status, body: (await response.json()) as ResponseBody };
  };
  const consent = async () => {
    const notice = await call("/api/notice");
    const recorded = await call("/api/consents", { clientId: "client-1", noticeVersion: notice.body.noticeVersion, consentedBy: "client-1" });
    expect(recorded.status).toBeLessThan(300);
  };
  const addEmployee = (id: string, clientId: string, displayName: string, leftOn: string | null = null) =>
    insert("INSERT INTO employees(id,client_id,display_name,left_on) VALUES(?,?,?,?)", id, clientId, displayName, leftOn);
  const addProcedure = (id: string, clientId: string, employeeId: string) =>
    insert(
      "INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES(?,?,?,?,?,?,?)",
      id,
      clientId,
      employeeId,
      "social_insurance_acquisition",
      "collecting_info",
      "2027-01-13",
      "2026-12-28T00:00:00Z",
    );
  const rows = (sql: string) => database.prepare(sql).all() as Array<Record<string, unknown>>;
  return { call, consent, insert, addEmployee, addProcedure, rows };
}

function addConsultation(portal: ReturnType<typeof createPortal>, input: { clientId: string; status: string; disposition: string; approvedBy: string | null }) {
  portal.insert(
    "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition) VALUES(?,?,?,?,?,?,?)",
    "consultation-1",
    input.clientId,
    "有給休暇",
    input.status,
    "2026-12-28T00:00:00Z",
    "2026-12-28T00:00:00Z",
    input.disposition,
  );
  portal.insert(
    "INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES(?,?,?,?,?,?,?)",
    "answer-1",
    "consultation-1",
    "5日です。",
    0.9,
    input.disposition,
    input.approvedBy,
    "2026-12-28T00:00:00Z",
  );
  for (const [id, locator, body] of [
    ["evidence-a", "第24条", "賃金は通貨で支払う。ただし例外がある。"],
    ["evidence-b", "第39条", "使用者は休暇（以下同じ。）を与えなければならない。"],
  ])
    portal.insert(
      "INSERT INTO evidence(id,kind,title,locator,source_url,source_version,fetched_at,body) VALUES(?,?,?,?,?,?,?,?)",
      id,
      "law",
      "労働基準法",
      locator,
      `https://laws.e-gov.go.jp/${id}`,
      "1",
      "2026-12-01T00:00:00Z",
      body,
    );
  portal.insert(
    "INSERT INTO agent_runs(id,consultation_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES(?,?,?,?,?,?,?,?,?)",
    "run-1",
    "consultation-1",
    "consultation",
    "model",
    "hash",
    JSON.stringify(["evidence-b", "evidence-a"]),
    0.9,
    input.disposition,
    "2026-12-28T00:00:00Z",
  );
}

const expectedCitations = [
  {
    evidenceId: "evidence-b",
    title: "労働基準法",
    locator: "第39条",
    sourceUrl: "https://laws.e-gov.go.jp/evidence-b",
    excerpt: "使用者は休暇（以下同じ。）を与えなければならない。…",
  },
  {
    evidenceId: "evidence-a",
    title: "労働基準法",
    locator: "第24条",
    sourceUrl: "https://laws.e-gov.go.jp/evidence-a",
    excerpt: "賃金は通貨で支払う。…",
  },
];

describe("portal consultation detail for a client", () => {
  it.each([
    { name: "approved and replied", status: "replied", disposition: "needs_review", approvedBy: "office" },
    { name: "auto answered", status: "auto_answered", disposition: "auto_answered", approvedBy: null },
  ])("returns the answer with citations in evidence order when $name", async ({ status, disposition, approvedBy }) => {
    const portal = createPortal();
    addConsultation(portal, { clientId: "client-1", status, disposition, approvedBy });
    const response = await portal.call("/api/consultations/consultation-1");
    expect(response.status).toBe(200);
    expect(response.body.consultation.answer).toEqual({ body: "5日です。", citations: expectedCitations });
  });

  it("returns no answer while the consultation needs review", async () => {
    const portal = createPortal();
    addConsultation(portal, { clientId: "client-1", status: "needs_review", disposition: "needs_review", approvedBy: null });
    const response = await portal.call("/api/consultations/consultation-1");
    expect(response.status).toBe(200);
    expect(response.body.consultation).not.toHaveProperty("answer");
    expect(JSON.stringify(response.body)).not.toContain("5日です。");
  });

  it("forbids another client's consultation", async () => {
    const portal = createPortal();
    addConsultation(portal, { clientId: "client-2", status: "replied", disposition: "needs_review", approvedBy: "office" });
    const response = await portal.call("/api/consultations/consultation-1");
    expect(response.status).toBe(403);
  });
});

const firstAnswers = { birthDate: "1990-04-02", gender: "女性", hiredOn: "2027-01-13", monthlyPayYen: "320000" };
const lastAnswers = {
  employmentType: "正社員",
  applicableInsurance: "健康保険・厚生年金保険・雇用保険",
  address: "東京都港区架空町1-2-3",
  pensionOrPersonalNumber: "123456789012",
  hasDependents: "なし",
};

function portalWithProcedure(clientId = "client-1") {
  const portal = createPortal();
  portal.addEmployee("employee-1", clientId, "架空花子");
  portal.addProcedure("procedure-1", clientId, "employee-1");
  return portal;
}

const informationValues = (body: ResponseBody) => Object.fromEntries(body.information.map((item) => [item.fieldKey, item.value]));

describe("portal procedure answers and detail for a client", () => {
  it("returns names, the deadline rule, null missing items and no draft", async () => {
    const portal = portalWithProcedure();
    const response = await portal.call("/api/procedures/procedure-1");
    expect(response.status).toBe(200);
    expect(response.body.procedureCase).toMatchObject({ id: "procedure-1", clientName: "架空商事株式会社", employeeName: "架空花子" });
    expect(response.body.deadlineRule).toEqual(expect.any(String));
    expect(response.body.draft).toBeNull();
    expect(informationValues(response.body)).toMatchObject({ displayName: "架空花子", birthDate: null, address: null, pensionOrPersonalNumber: null });
  });

  it("accumulates answers and drafts the procedure once every item is filled", async () => {
    const portal = portalWithProcedure();
    const first = await portal.call("/api/procedures/procedure-1/answer", { answers: firstAnswers });
    expect(first.status).toBe(200);
    expect(first.body.procedure.status).toBe("collecting_info");
    const second = await portal.call("/api/procedures/procedure-1/answer", { answers: lastAnswers });
    expect(second.status).toBe(200);
    expect(second.body.procedure.status).toBe("drafted");
    const detail = await portal.call("/api/procedures/procedure-1");
    expect(detail.body.procedureCase.status).toBe("drafted");
    expect(detail.body.draft).toBeNull();
    expect(informationValues(detail.body)).toMatchObject({
      ...firstAnswers,
      employmentType: "正社員",
      applicableInsurance: lastAnswers.applicableInsurance,
      address: lastAnswers.address,
      hasDependents: "なし",
    });
    expect(informationValues(detail.body).pensionOrPersonalNumber).toMatch(/^[^0-9A-Za-z]+9012$/);
    expect(JSON.stringify(detail.body)).not.toContain("123456789012");
  });

  it.each([
    { name: "an unknown field", answers: { unknownField: "value" } },
    { name: "an invalid dependents value", answers: { hasDependents: "yes" } },
    { name: "an invalid gender", answers: { gender: "不明な値" } },
    { name: "an invalid birth date", answers: { birthDate: "1990/04/02" } },
    { name: "a nonexistent date", answers: { birthDate: "1990-13-45" } },
    { name: "a non numeric pay", answers: { monthlyPayYen: "三十万" } },
  ])("rejects $name", async ({ answers }) => {
    const portal = portalWithProcedure();
    const response = await portal.call("/api/procedures/procedure-1/answer", { answers });
    expect(response.status).toBe(400);
  });

  it("forbids answering and reading another company's procedure", async () => {
    const portal = portalWithProcedure("client-2");
    expect((await portal.call("/api/procedures/procedure-1/answer", { answers: firstAnswers })).status).toBe(403);
    expect((await portal.call("/api/procedures/procedure-1")).status).toBe(403);
    expect(portal.rows("SELECT * FROM application_drafts")).toEqual([]);
  });
});

const leaveEvent = (employeeId: string) => ({
  clientId: "client-1",
  kind: "leave",
  employeeId,
  leaveDate: "2027-01-31",
  employee: { displayName: "架空花子", applicableInsurance: "健康保険・厚生年金保険・雇用保険" },
});

describe("portal leave registration", () => {
  it("sets the left date and creates a loss procedure without duplicating the employee", async () => {
    const portal = createPortal();
    await portal.consent();
    portal.addEmployee("employee-1", "client-1", "架空花子");
    const response = await portal.call("/api/employee-events", leaveEvent("employee-1"));
    expect(response.status).toBe(200);
    expect(portal.rows("SELECT id,left_on FROM employees")).toEqual([{ id: "employee-1", left_on: "2027-01-31" }]);
    expect(portal.rows("SELECT employee_id,kind FROM procedure_cases")).toEqual([{ employee_id: "employee-1", kind: "social_insurance_loss" }]);
  });

  it.each([
    { name: "another company's employee", clientId: "client-2", leftOn: null, status: 404 },
    { name: "an employee who already left", clientId: "client-1", leftOn: "2026-12-01", status: 409 },
  ])("returns $status for $name", async ({ clientId, leftOn, status }) => {
    const portal = createPortal();
    await portal.consent();
    portal.addEmployee("employee-1", clientId, "架空花子", leftOn);
    const response = await portal.call("/api/employee-events", leaveEvent("employee-1"));
    expect(response.status).toBe(status);
    expect(portal.rows("SELECT left_on FROM employees")).toEqual([{ left_on: leftOn }]);
    expect(portal.rows("SELECT * FROM procedure_cases")).toEqual([]);
  });
});

describe("employee list order", () => {
  it("lists newest registration first for a client and by name for office", async () => {
    const portal = createPortal();
    await portal.consent();
    for (const displayName of ["Bravo", "Charlie", "Alpha"]) {
      const joined = await portal.call("/api/employee-events", { clientId: "client-1", kind: "join", employee: { displayName } });
      expect(joined.status).toBe(200);
    }
    const names = (body: ResponseBody) => body.employees.map((employee) => employee.displayName);
    expect(names((await portal.call("/api/employees?clientId=client-1")).body)).toEqual(["Alpha", "Charlie", "Bravo"]);
    expect(names((await portal.call("/api/employees?clientId=client-1", undefined, officeAuthorization)).body)).toEqual(["Alpha", "Bravo", "Charlie"]);
  });
});
