import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  exec(sql: string): void;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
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
const flagOnEnvironment = (db: D1LikeDatabase) =>
  ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" }) as never;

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
        const result = database.prepare(sql).run(...values) as { changes: number };
        return { success: true, meta: { changes: result.changes } };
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
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  database
    .prepare(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)",
    )
    .run(
      "client-a",
      "Client A",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-a2",
      "Client A2",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-b",
      "Client B",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-b",
    );
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run(
      "owner-a",
      "tenant-a",
      "owner@example.com",
      passwordHash,
      "Owner",
      now,
      "staff-a",
      "tenant-a",
      "staff@example.com",
      passwordHash,
      null,
      now,
      "owner-b",
      "tenant-b",
      "owner-b@example.com",
      passwordHash,
      "Owner",
      now,
    );
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("staff-role", "tenant-a", "Staff", now);
  for (const scope of ["consultation", "procedure", "grant", "client"])
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("staff-role", scope);
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "staff-role");
  database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("staff-a", "client-a");
  database.prepare("INSERT INTO grant_courses(id,course_name,source_url) VALUES (?,?,?)").run("course-1", "Course 1", "https://example.com/course-1");
  database
    .prepare("INSERT INTO grant_course_requirements(course_id,requirement_text,confirmable_by) VALUES (?,?,?)")
    .run("course-1", "Employee record", "employee_records");
  database
    .prepare("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?),(?,?,?)")
    .run("employee-a", "client-a", "Employee A", "employee-b", "client-b", "Employee B");
  database
    .prepare("INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("evidence-1", "law", "Law 1", "article 1", "https://example.com/law", "v1", null, null, now, "Body 1");
  for (const [id, clientId] of [
    ["procedure-a", "client-a"],
    ["procedure-b", "client-b"],
  ]) {
    database.prepare("INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES (?,?,?,?,?)").run(id, clientId, "acquisition", "drafted", now);
    database
      .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
      .run(`${id}-draft`, id, "shaho-acquisition-v1", "{}", JSON.stringify({ errors: [] }), "drafted");
  }
  for (const [id, clientId, status] of [
    ["consultation-a", "client-a", "needs_review"],
    ["consultation-b", "client-b", "replied"],
  ]) {
    database
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
      .run(id, clientId, "Question", status, now, now, "answer", "[]");
    database
      .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
      .run(`answer-${id}`, id, "Answer", 0.9, "answer", status === "replied" ? "owner-b" : null, now);
    database
      .prepare(
        "INSERT INTO agent_runs(id,consultation_id,procedure_case_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
      )
      .run(`run-${id}`, id, null, "answer", "model", "hash", "[]", 0.9, "answer", now);
  }
  return createD1Database(database);
};

const loginCookie = async (db: D1LikeDatabase, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    flagOnEnvironment(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

const getWithCookie = (path: string, cookie: string, db: D1LikeDatabase) => app.request(path, { headers: { cookie } }, flagOnEnvironment(db));

describe("tenant-scoped routes", () => {
  it("rejects a request without a session on every new route", async () => {
    const db = await seedDatabase();
    for (const path of [
      "/api/me",
      "/api/clients",
      "/api/clients/client-a",
      "/api/employees?clientId=client-a",
      "/api/evidence",
      "/api/grant-courses",
      "/api/agent-runs",
    ]) {
      const response = await app.request(path, {}, flagOnEnvironment(db));
      expect(response.status, path).toBe(401);
    }
  });

  it("returns the signed-in user from /api/me", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const response = await getWithCookie("/api/me", cookie, db);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ id: "staff-a", tenantId: "tenant-a" });
  });

  it("returns the client-company user's clientId from /api/me", async () => {
    const db = await seedDatabase();
    const { passwordHash } = migratedTemplate();
    await db
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .bind("client-user", "tenant-a", "client-user@example.com", passwordHash, null, now)
      .run();
    await db
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
      .bind("client-org", "tenant-a", "client", null, "client-a", now, now)
      .run();
    await db.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").bind("client-user", "client-org").run();
    const cookie = await loginCookie(db, "client-user@example.com");
    const response = await getWithCookie("/api/me", cookie, db);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ clientId: "client-a" });
  });

  it("lists only the clients assigned to a staff user and returns an assigned client", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const list = await getWithCookie("/api/clients", cookie, db);
    expect(list.status).toBe(200);
    expect(((await list.json()) as { clients: Array<{ id: string }> }).clients.map((client) => client.id)).toEqual(["client-a"]);
    const assigned = await getWithCookie("/api/clients/client-a", cookie, db);
    expect(assigned.status).toBe(200);
    expect((await getWithCookie("/api/clients/client-a2", cookie, db)).status).toBe(403);
    expect((await getWithCookie("/api/clients/client-b", cookie, db)).status).toBe(403);
  });

  it("lists every client of the Owner's tenant and no client of another tenant", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "owner@example.com");
    const list = await getWithCookie("/api/clients", cookie, db);
    expect(list.status).toBe(200);
    expect(((await list.json()) as { clients: Array<{ id: string }> }).clients.map((client) => client.id).sort()).toEqual(["client-a", "client-a2"]);
    expect((await getWithCookie("/api/clients/client-b", cookie, db)).status).toBe(403);
  });

  it("returns employees of an assigned client and refuses an unassigned or other-tenant client", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const assigned = await getWithCookie("/api/employees?clientId=client-a", cookie, db);
    expect(assigned.status).toBe(200);
    expect(((await assigned.json()) as { employees: Array<{ id: string }> }).employees.map((employee) => employee.id)).toEqual(["employee-a"]);
    expect((await getWithCookie("/api/employees?clientId=client-a2", cookie, db)).status).toBe(403);
    expect((await getWithCookie("/api/employees?clientId=client-b", cookie, db)).status).toBe(403);
    expect((await getWithCookie("/api/employees", cookie, db)).status).toBe(200);
  });

  it("returns evidence and grant courses to a user with the matching scope", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    expect((await getWithCookie("/api/evidence", cookie, db)).status).toBe(200);
    expect((await getWithCookie("/api/evidence/evidence-1", cookie, db)).status).toBe(200);
    expect((await getWithCookie("/api/grant-courses", cookie, db)).status).toBe(200);
  });

  it("returns agent runs of an assigned consultation and refuses another tenant's consultation", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const assigned = await getWithCookie("/api/agent-runs?consultationId=consultation-a", cookie, db);
    expect(assigned.status).toBe(200);
    expect((await getWithCookie("/api/agent-runs?consultationId=consultation-b", cookie, db)).status).toBe(403);
  });

  it("lists agent runs only for a requested client the user can view", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const other = await getWithCookie("/api/agent-runs?clientId=client-b", cookie, db);
    expect(other.status).toBe(200);
    expect(((await other.json()) as { agentRuns: Array<{ id: string }> }).agentRuns).toEqual([]);
    const own = await getWithCookie("/api/agent-runs?clientId=client-a", cookie, db);
    expect(((await own.json()) as { agentRuns: Array<{ id: string }> }).agentRuns.map((run) => run.id)).toEqual(["run-consultation-a"]);
  }, 30000);

  it("saves an answer for an assigned consultation and refuses one of another tenant", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "owner@example.com");
    const put = (consultationId: string) =>
      app.request(
        `/api/consultations/${consultationId}/answer`,
        { method: "PUT", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ body: "Edited answer" }) },
        flagOnEnvironment(db),
      );
    expect((await put("consultation-a")).status).toBe(200);
    expect((await put("consultation-b")).status).toBe(403);
  });

  it("answers a procedure of an assigned client and refuses one of another client", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const answer = (procedureId: string) =>
      app.request(
        `/api/procedures/${procedureId}/answer`,
        { method: "POST", headers: { "content-type": "application/json", cookie }, body: JSON.stringify({ answers: {} }) },
        flagOnEnvironment(db),
      );
    expect((await answer("procedure-a")).status).not.toBe(403);
    expect((await answer("procedure-b")).status).toBe(403);
  });

  it("lists the consultations with the client name, the status counts and the total", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "owner@example.com");
    const response = await getWithCookie("/api/consultations?limit=50&offset=0", cookie, db);
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      consultations: Array<{ clientName?: string }>;
      total?: number;
      statusCounts?: Record<string, number>;
    };
    expect(body.consultations.length).toBeGreaterThan(0);
    expect(body.consultations.every((item) => typeof item.clientName === "string" && item.clientName.length > 0)).toBe(true);
    expect(body.total).toBe(body.consultations.length);
    expect(body.statusCounts).toBeDefined();
    expect(Object.values(body.statusCounts ?? {}).reduce((sum, count) => sum + count, 0)).toBe(body.total);
  });

  it("returns the detail of a consultation to a signed-in user who may view its client", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "owner@example.com");
    const response = await getWithCookie("/api/consultations/consultation-a?clientId=", cookie, db);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { consultation: { id: string } }).consultation.id).toBe("consultation-a");
  });

  it("lists only the consultations of the signed-in user's clients", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const response = await getWithCookie("/api/consultations", cookie, db);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { consultations: Array<{ id: string }> }).consultations.map((item) => item.id)).toEqual(["consultation-a"]);
  });

  it("serves the web shell for a page route when a session is signed in", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "staff@example.com");
    const environment = {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      ASSETS: { fetch: async () => new Response("web-shell", { status: 200 }) },
    } as never;
    const response = await app.request("/admin/consultations", { headers: { cookie } }, environment);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("web-shell");
  });
});

const officeHeader = `Basic ${btoa("office:secret")}`;
const clientHeader = `Basic ${btoa("client:client-secret")}`;
const flagOffEnvironment = (db: D1LikeDatabase) =>
  ({
    DB: db,
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
    CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-a2" }]),
  }) as never;

const sendJson = (path: string, method: string, body: unknown, headers: Record<string, string>, environment: never) =>
  app.request(path, { method, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) }, environment);

const editedClient = { name: "Edited", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" };

const storedName = async (db: D1LikeDatabase, id: string) => (await db.prepare("SELECT name FROM clients WHERE id=?").bind(id).first<{ name: string }>())?.name;

const createAcquisition = async (db: D1LikeDatabase, employee: Record<string, unknown>) => {
  await db.prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)").bind("client-a", "v3", "office", now).run();
  const response = await sendJson(
    "/api/employee-events",
    "POST",
    { clientId: "client-a", kind: "join", employee },
    { authorization: officeHeader },
    flagOffEnvironment(db),
  );
  expect(response.status).toBeLessThan(300);
  return ((await response.json()) as { procedureCaseId: string }).procedureCaseId;
};

const completeEmployee = {
  displayName: "山田太郎",
  address: "千葉県勝浦市",
  employmentType: "正社員",
  hiredOn: "2027-01-13",
  monthlyPayYen: 320000,
  applicableInsurance: "健康保険・厚生年金保険・雇用保険",
  prefecture: "千葉県",
  ageYears: 42,
};

type DetailBody = {
  detail?: {
    clientName: string | null;
    employee: { displayName: string; ageYears: number | null; hiredOn: string | null } | null;
    filing: {
      monthlyPayYen: number;
      health: { grade: number };
      pension: { grade: number } | null;
      premiumBreakdown: Array<{ item: string; rate: number; employeeAmountYen: number }>;
    } | null;
    deadlineRule: string | null;
    basis: Array<{ title: string; locator: string | null }>;
    questions: Array<{ question: string; answer: string | null }>;
  };
};

describe("procedure detail data and questions", () => {
  it("returns the filing, premiums, law articles and employee of an acquisition to the office", async () => {
    const db = await seedDatabase();
    const procedureId = await createAcquisition(db, completeEmployee);
    const response = await app.request(
      `/api/procedures/${procedureId}?clientId=client-a`,
      { headers: { authorization: officeHeader } },
      flagOffEnvironment(db),
    );
    expect(response.status).toBe(200);
    const { detail } = (await response.json()) as DetailBody;
    expect(detail?.clientName).toBe("Client A");
    expect(detail?.employee).toEqual({ displayName: "山田太郎", ageYears: 42, hiredOn: "2027-01-13", leaveDate: null });
    expect(detail?.filing?.monthlyPayYen).toBe(320000);
    expect(detail?.filing?.health.grade).toBe(23);
    expect(detail?.filing?.pension?.grade).toBe(20);
    expect(detail?.filing?.premiumBreakdown).toEqual([
      { item: "health", rate: 0.0973, employeeAmountYen: 15568 },
      { item: "care", rate: 0.0162, employeeAmountYen: 2592 },
      { item: "support", rate: 0.0023, employeeAmountYen: 368 },
      { item: "pension", rate: 0.183, employeeAmountYen: 29280 },
    ]);
    expect(detail?.deadlineRule).toBe("事実発生から5日以内");
    expect(detail?.basis.map(({ title, locator }) => `${title} ${locator}`)).toEqual(["健康保険法施行規則 第24条", "厚生年金保険法施行規則 第15条"]);
    expect(detail?.questions).toEqual([]);
  });

  it("omits the care premium under age 40", async () => {
    const db = await seedDatabase();
    const procedureId = await createAcquisition(db, { ...completeEmployee, ageYears: 39 });
    const response = await app.request(
      `/api/procedures/${procedureId}?clientId=client-a`,
      { headers: { authorization: officeHeader } },
      flagOffEnvironment(db),
    );
    const { detail } = (await response.json()) as DetailBody;
    expect(detail?.filing?.premiumBreakdown.map((item) => item.item)).toEqual(["health", "support", "pension"]);
  });

  it("returns detail to a tenant user assigned to the client and refuses another client or tenant", async () => {
    const db = await seedDatabase();
    const staff = await loginCookie(db, "staff@example.com");
    const allowed = await getWithCookie("/api/procedures/procedure-a?clientId=client-a", staff, db);
    expect(allowed.status).toBe(200);
    expect(((await allowed.json()) as DetailBody).detail).toBeDefined();
    for (const [email, path] of [
      ["staff@example.com", "/api/procedures/procedure-b?clientId=client-b"],
      ["owner-b@example.com", "/api/procedures/procedure-a?clientId=client-a"],
    ]) {
      const refused = await getWithCookie(path, await loginCookie(db, email), db);
      expect(refused.status).toBe(403);
      expect(((await refused.json()) as DetailBody).detail).toBeUndefined();
    }
  });

  it("refuses the detail to another client principal", async () => {
    const db = await seedDatabase();
    const response = await app.request("/api/procedures/procedure-a?clientId=client-a", { headers: { authorization: clientHeader } }, flagOffEnvironment(db));
    expect(response.status).toBe(403);
    expect(((await response.json()) as DetailBody).detail).toBeUndefined();
  });

  it.each([{ fieldKey: "employmentType", value: "正社員", question: "雇用形態を入力してください。" }])(
    "stores the question for a missing $fieldKey and records its answer",
    async ({ fieldKey, value, question }) => {
      const db = await seedDatabase();
      const procedureId = await createAcquisition(db, { ...completeEmployee, [fieldKey]: undefined });
      const detailPath = `/api/procedures/${procedureId}?clientId=client-a`;
      const read = async () =>
        ((await (await app.request(detailPath, { headers: { authorization: officeHeader } }, flagOffEnvironment(db))).json()) as DetailBody).detail?.questions;
      expect(await read()).toEqual([{ question, answer: null }]);
      const answered = await sendJson(
        `/api/procedures/${procedureId}/answer`,
        "POST",
        { answers: { [fieldKey]: value } },
        { authorization: officeHeader },
        flagOffEnvironment(db),
      );
      expect(answered.status).toBe(200);
      expect(await read()).toEqual([{ question, answer: value }]);
    },
  );
});

describe("client update route", () => {
  it("lets the office update a client with basic auth", async () => {
    const db = await seedDatabase();
    const response = await sendJson("/api/clients/client-a", "PUT", editedClient, { authorization: officeHeader }, flagOffEnvironment(db));
    expect(response.status).toBe(200);
    expect(await storedName(db, "client-a")).toBe("Edited");
  });

  it("refuses a client principal, even for its own client", async () => {
    const db = await seedDatabase();
    const response = await sendJson("/api/clients/client-a2", "PUT", editedClient, { authorization: clientHeader }, flagOffEnvironment(db));
    expect(response.status).toBe(403);
    expect(await storedName(db, "client-a2")).toBe("Client A2");
  });

  it("lets the tenant owner update its client and records an audit event", async () => {
    const db = await seedDatabase();
    const cookie = await loginCookie(db, "owner@example.com");
    const count = async () =>
      (await db.prepare("SELECT COUNT(*) AS count FROM audit_events WHERE tenant_id=?").bind("tenant-a").first<{ count: number }>())?.count ?? 0;
    const before = await count();
    const response = await sendJson("/api/clients/client-a", "PUT", editedClient, { cookie }, flagOnEnvironment(db));
    expect(response.status).toBe(200);
    expect(await storedName(db, "client-a")).toBe("Edited");
    expect(await count()).toBe(before + 1);
  });

  it.each([
    { actor: "another tenant's owner", email: "owner-b@example.com" },
    { actor: "a non-owner tenant user", email: "staff@example.com" },
  ])("refuses $actor", async ({ email }) => {
    const db = await seedDatabase();
    const response = await sendJson("/api/clients/client-a", "PUT", editedClient, { cookie: await loginCookie(db, email) }, flagOnEnvironment(db));
    expect(response.status).toBe(403);
    expect(await storedName(db, "client-a")).toBe("Client A");
  });

  it.each(["name", "prefecture", "municipality", "industry", "employeeBand"])("rejects a blank %s", async (field) => {
    const db = await seedDatabase();
    const response = await sendJson("/api/clients/client-a", "PUT", { ...editedClient, [field]: " " }, { authorization: officeHeader }, flagOffEnvironment(db));
    expect(response.status).toBe(400);
    expect(await storedName(db, "client-a")).toBe("Client A");
  });

  it("answers 404 for an unknown client", async () => {
    const db = await seedDatabase();
    const response = await sendJson("/api/clients/unknown", "PUT", editedClient, { authorization: officeHeader }, flagOffEnvironment(db));
    expect(response.status).toBe(404);
  });
});

describe("client work rules route", () => {
  const seedRules = async () => {
    const db = await seedDatabase();
    for (const [ruleId, clientId] of [
      ["rule-a", "client-a"],
      ["rule-b", "client-b"],
    ])
      await db
        .prepare("INSERT INTO work_rules(id,client_id,version,effective_on,source_name,extracted_text) VALUES (?,?,?,?,?,?)")
        .bind(ruleId, clientId, "v1", "2026-04-01", "就業規則", "本文")
        .run();
    return db;
  };

  it("returns only that client's work rules to a viewer", async () => {
    const db = await seedRules();
    const response = await getWithCookie("/api/clients/client-a/work-rules", await loginCookie(db, "staff@example.com"), db);
    expect(response.status).toBe(200);
    expect(((await response.json()) as { workRules: Array<{ id: string }> }).workRules.map((rule) => rule.id)).toEqual(["rule-a"]);
  });

  it("refuses those who cannot view the client", async () => {
    const db = await seedRules();
    const tenantResponse = await getWithCookie("/api/clients/client-a/work-rules", await loginCookie(db, "owner-b@example.com"), db);
    expect(tenantResponse.status).toBe(403);
    const clientResponse = await app.request("/api/clients/client-a/work-rules", { headers: { authorization: clientHeader } }, flagOffEnvironment(db));
    expect(clientResponse.status).toBe(403);
  });

  it("answers 404 for an unknown client", async () => {
    const db = await seedRules();
    const response = await app.request("/api/clients/unknown/work-rules", { headers: { authorization: officeHeader } }, flagOffEnvironment(db));
    expect(response.status).toBe(404);
  });
});

describe("evidence list order", () => {
  it("lists entries in registration order before title order", async () => {
    const db = await seedDatabase();
    for (const [id, title, fetchedAt] of [
      ["order-late", "AAA 順序確認", "2000-01-02T00:00:00.000Z"],
      ["order-early", "ZZZ 順序確認", "2000-01-01T00:00:00.000Z"],
    ])
      await db
        .prepare(
          "INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)",
        )
        .bind(id, "law", title, "第1条", `https://example.com/${id}`, "v1", null, null, fetchedAt, "本文。")
        .run();
    const response = await app.request("/api/evidence?limit=2&offset=0", { headers: { authorization: officeHeader } }, flagOffEnvironment(db));
    expect(response.status).toBe(200);
    expect(((await response.json()) as { evidence: Array<{ id: string }> }).evidence.map((item) => item.id)).toEqual(["order-early", "order-late"]);
  });
});

describe("consultation list agent evidence", () => {
  it("uses the newest agent run evidence count for a consultation with multiple runs", async () => {
    const db = await seedDatabase();
    await db
      .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
      .bind("consultation-runs", "client-a", "Question", "needs_review", now, now, "answer", "[]")
      .run();
    for (const [id, evidence, createdAt] of [
      ["run-old", '["old"]', "2026-01-01T00:00:00Z"],
      ["run-new", '["new-1","new-2","new-3"]', "2026-01-02T00:00:00Z"],
    ]) {
      await db
        .prepare(
          "INSERT INTO agent_runs(id,consultation_id,procedure_case_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)",
        )
        .bind(id, "consultation-runs", null, "answer", "model", "hash", evidence, 0.9, "answer", createdAt)
        .run();
    }
    const response = await app.request("/api/consultations", { headers: { authorization: officeHeader } }, flagOffEnvironment(db));
    expect(response.status).toBe(200);
    const body = (await response.json()) as { consultations: Array<{ id: string; evidenceCount?: number }> };
    expect(body.consultations.find((row) => row.id === "consultation-runs")?.evidenceCount).toBe(3);
  });
});
