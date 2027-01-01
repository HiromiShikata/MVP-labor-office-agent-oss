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
const officeHeader = `Basic ${btoa("office:secret")}`;
const clientHeader = `Basic ${btoa("client:client-secret")}`;
const environmentFor = (db: D1LikeDatabase) =>
  ({
    DB: db,
    BASIC_AUTH_USERNAME: "office",
    BASIC_AUTH_PASSWORD: "secret",
    CLIENT_CREDENTIALS: JSON.stringify([{ username: "client", password: "client-secret", clientId: "client-a" }]),
  }) as never;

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
  const { image } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "千葉県", "勝浦市", "食品", "1-10", now);
  database.prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)").run("client-a", "v3", "office", now);
  return createD1Database(database);
};

const sendJson = (db: D1LikeDatabase, path: string, body: unknown, authorization: string) =>
  app.request(path, { method: "POST", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify(body) }, environmentFor(db));

const completeEmployee = {
  displayName: "山田太郎",
  birthDate: "1984-06-17",
  gender: "男性",
  employmentType: "正社員",
  hiredOn: "2027-01-13",
  monthlyPayYen: 320000,
  applicableInsurance: "健康保険・厚生年金保険・雇用保険",
  prefecture: "千葉県",
  ageYears: 42,
  pensionOrPersonalNumber: "123456789012",
  hasDependents: "なし",
};

const count = async (db: D1LikeDatabase, sql: string, value: string) => (await db.prepare(sql).bind(value).first<{ n: number }>())?.n ?? -1;

const deadlineRows = (db: D1LikeDatabase, procedureId: string) =>
  db.prepare("SELECT due_on FROM deadlines WHERE procedure_case_id=? ORDER BY due_on").bind(procedureId).all<{ due_on: string }>();

describe("resignation registration saves a loss draft and its deadline", () => {
  it.each([
    { leaveDate: "2026-09-30", lossDate: "2026-10-01", deadlineOn: "2026-10-06" },
    { leaveDate: "2026-12-31", lossDate: "2027-01-01", deadlineOn: "2027-01-06" },
  ])("resignation on $leaveDate: draft, one deadline, and the detail screen API", async ({ leaveDate, lossDate, deadlineOn }) => {
    const db = await seedDatabase();
    const employee = { displayName: "山田太郎", applicableInsurance: "健康保険・厚生年金保険・雇用保険" };
    const response = await sendJson(db, "/api/employee-events", { clientId: "client-a", kind: "leave", leaveDate, employee }, officeHeader);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { procedureCaseId: string; deadlineOn: string };
    expect(body.deadlineOn).toBe(deadlineOn);

    const draft = await db
      .prepare("SELECT payload_json,status,schema_version FROM application_drafts WHERE procedure_case_id=?")
      .bind(body.procedureCaseId)
      .first<{ payload_json: string; status: string; schema_version: string }>();
    expect(draft?.status).toBe("drafted");
    expect(draft?.schema_version).toBe("shaho-loss-v1");
    expect(JSON.parse(draft?.payload_json ?? "{}")).toEqual({ ...employee, leaveDate, lossDate });
    expect((await deadlineRows(db, body.procedureCaseId)).results).toEqual([{ due_on: deadlineOn }]);

    const detail = await app.request(
      `/api/procedures/${body.procedureCaseId}?clientId=client-a`,
      { headers: { authorization: officeHeader } },
      environmentFor(db),
    );
    expect(detail.status).toBe(200);
    const detailBody = (await detail.json()) as {
      procedureCase: { kind: string; dueOn: string | null };
      deadline: { dueOn: string } | null;
      draft: { payloadJson: string } | null;
    };
    expect(detailBody.procedureCase.kind).toBe("social_insurance_loss");
    expect(detailBody.deadline?.dueOn).toBe(deadlineOn);
    expect(JSON.parse(detailBody.draft?.payloadJson ?? "{}")).toMatchObject({ displayName: "山田太郎", lossDate });
  });

  it.each([
    { name: "an empty validation record", validationErrors: [], expected: { procedureStatus: "submission_waiting", draftStatus: "approved" } },
    { name: "one missing field", validationErrors: ["leaveDate"], expected: { procedureStatus: "drafted", draftStatus: "drafted" } },
    {
      name: "several missing fields",
      validationErrors: ["leaveDate", "applicableInsurance"],
      expected: { procedureStatus: "drafted", draftStatus: "drafted" },
    },
  ])("bulk approval of the loss case handles $name", async ({ validationErrors, expected }) => {
    const db = await seedDatabase();
    const created = await sendJson(
      db,
      "/api/employee-events",
      { clientId: "client-a", kind: "leave", leaveDate: "2026-12-31", employee: { displayName: "山田太郎", applicableInsurance: "健康保険" } },
      officeHeader,
    );
    const { procedureCaseId } = (await created.json()) as { procedureCaseId: string };
    await db
      .prepare("UPDATE application_drafts SET validation_json=? WHERE procedure_case_id=?")
      .bind(JSON.stringify({ errors: validationErrors }), procedureCaseId)
      .run();
    const approved = await app.request(
      "/api/procedures/bulk-approve",
      {
        method: "POST",
        headers: { authorization: officeHeader, "content-type": "application/json", "X-Client-Id": "client-a" },
        body: JSON.stringify({ procedureCaseIds: [procedureCaseId] }),
      },
      environmentFor(db),
    );
    expect(approved.status).toBe(200);
    const result = (await approved.json()) as { results: Array<Record<string, unknown>> };
    if (validationErrors.length === 0) {
      expect(result).toEqual({ results: [{ procedureCaseId, status: "submission_waiting" }] });
    } else {
      expect(result.results[0]).toMatchObject({ procedureCaseId, error: "missing_required_fields", missingFields: validationErrors });
    }
    expect(await db.prepare("SELECT status FROM procedure_cases WHERE id=?").bind(procedureCaseId).first<{ status: string }>()).toEqual({
      status: expected.procedureStatus,
    });
    const draft = await db.prepare("SELECT status,approved_by,approved_at FROM application_drafts WHERE procedure_case_id=?").bind(procedureCaseId).first<{
      status: string;
      approved_by: string | null;
      approved_at: string | null;
    }>();
    expect(draft?.status).toBe(expected.draftStatus);
    if (validationErrors.length === 0) {
      expect(draft?.approved_by).toBe("office");
      expect(draft?.approved_at).not.toBeNull();
    } else {
      expect(draft?.approved_by).toBeNull();
      expect(draft?.approved_at).toBeNull();
    }
  });
});

describe("joins whose information is incomplete keep one deadline", () => {
  it("creates the deadline from a known hire date, and completing the information adds no second row", async () => {
    const db = await seedDatabase();
    const created = await sendJson(
      db,
      "/api/employee-events",
      { clientId: "client-a", kind: "join", employee: { ...completeEmployee, address: undefined } },
      officeHeader,
    );
    expect(created.status).toBe(200);
    const { procedureCaseId, status } = (await created.json()) as { procedureCaseId: string; status: string };
    expect(status).toBe("collecting_info");
    expect((await deadlineRows(db, procedureCaseId)).results).toEqual([{ due_on: "2027-01-18" }]);

    const answered = await sendJson(db, `/api/procedures/${procedureCaseId}/answer`, { answers: { address: "千葉県勝浦市" } }, clientHeader);
    expect(answered.status).toBe(200);
    expect(((await answered.json()) as { procedure: { status: string } }).procedure.status).toBe("drafted");
    expect((await deadlineRows(db, procedureCaseId)).results).toEqual([{ due_on: "2027-01-18" }]);
  });

  it("creates the deadline when the hire date is supplied later through the answer", async () => {
    const db = await seedDatabase();
    const created = await sendJson(db, "/api/employee-events", { clientId: "client-a", kind: "join", employee: { displayName: "山田太郎" } }, officeHeader);
    const { procedureCaseId } = (await created.json()) as { procedureCaseId: string };
    expect((await deadlineRows(db, procedureCaseId)).results).toEqual([]);

    const answered = await sendJson(db, `/api/procedures/${procedureCaseId}/answer`, { answers: { hiredOn: "2027-01-13" } }, clientHeader);
    expect(answered.status).toBe(200);
    expect((await deadlineRows(db, procedureCaseId)).results).toEqual([{ due_on: "2027-01-18" }]);
  });

  it("completing a collecting case through the join route keeps exactly one deadline row", async () => {
    const db = await seedDatabase();
    const created = await sendJson(
      db,
      "/api/employee-events",
      { clientId: "client-a", kind: "join", employee: { ...completeEmployee, address: undefined } },
      officeHeader,
    );
    const { procedureCaseId } = (await created.json()) as { procedureCaseId: string };
    const completed = await sendJson(
      db,
      "/api/employee-events",
      { clientId: "client-a", kind: "join", procedureCaseId, employee: { ...completeEmployee, address: "千葉県勝浦市" } },
      officeHeader,
    );
    expect(completed.status).toBe(200);
    expect(((await completed.json()) as { status: string }).status).toBe("drafted");
    expect((await deadlineRows(db, procedureCaseId)).results).toEqual([{ due_on: "2027-01-18" }]);
    expect(await count(db, "SELECT COUNT(*) AS n FROM deadlines WHERE procedure_case_id=?", procedureCaseId)).toBe(1);
  });
});
