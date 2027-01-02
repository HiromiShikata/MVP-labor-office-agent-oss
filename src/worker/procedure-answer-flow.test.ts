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
  database
    .prepare("INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("evidence-health", "law", "健康保険法施行規則", "第24条", "https://example.com/health", "v1", null, null, now, "健康保険の届出。");
  database
    .prepare("INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?,?,?,?,?,?,?,?,?,?)")
    .run("evidence-pension", "law", "厚生年金保険法施行規則", "第15条", "https://example.com/pension", "v1", null, null, now, "厚生年金の届出。");
  return createD1Database(database);
};

const sendJson = (db: D1LikeDatabase, path: string, body: unknown, authorization: string) =>
  app.request(path, { method: "POST", headers: { authorization, "content-type": "application/json" }, body: JSON.stringify(body) }, environmentFor(db));

const completeEmployee = {
  displayName: "山田太郎",
  birthDate: "1984-06-17",
  gender: "男性",
  address: "千葉県勝浦市",
  employmentType: "正社員",
  hiredOn: "2027-01-13",
  monthlyPayYen: 320000,
  applicableInsurance: "健康保険・厚生年金保険・雇用保険",
  prefecture: "千葉県",
  ageYears: 42,
  pensionOrPersonalNumber: "123456789012",
  hasDependents: "なし",
};

const completeEmployeeForCase = (employee: Record<string, unknown>, answers: Record<string, string>, ageYears: number) => ({
  ...completeEmployee,
  birthDate: typeof employee.birthDate === "string" ? employee.birthDate : (answers.birthDate ?? completeEmployee.birthDate),
  monthlyPayYen: typeof employee.monthlyPayYen === "number" ? employee.monthlyPayYen : Number(answers.monthlyPayYen ?? completeEmployee.monthlyPayYen),
  ageYears,
});

type DetailResponse = {
  procedureCase: { status: string };
  deadline: { dueOn: string } | null;
  draft: { payloadJson: string; status: string } | null;
  detail: {
    filing: unknown;
    employee: unknown;
    deadlineRule: string | null;
    questions: Array<{ question: string; answer: string | null }>;
  };
};

type AnswerCase = { name: string; employee: Record<string, unknown>; answers: Record<string, string>; ageYears: number };

const createAcquisition = async (db: D1LikeDatabase, employee: Record<string, unknown>, authorization = officeHeader) => {
  const response = await sendJson(db, "/api/employee-events", { clientId: "client-a", kind: "join", employee }, authorization);
  expect(response.status).toBeLessThan(300);
  return ((await response.json()) as { procedureCaseId: string }).procedureCaseId;
};

const detail = async (db: D1LikeDatabase, procedureId: string): Promise<DetailResponse> => {
  const response = await app.request(`/api/procedures/${procedureId}?clientId=client-a`, { headers: { authorization: officeHeader } }, environmentFor(db));
  expect(response.status).toBe(200);
  return (await response.json()) as DetailResponse;
};

const seedDraftWithoutDerivedData = async (db: D1LikeDatabase) => {
  await db
    .prepare(
      "INSERT INTO employees(id,client_id,display_name,hired_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES (?,?,?,?,?,?,?,?)",
    )
    .bind("employee-seeded", "client-a", "佐藤花子", "2027-01-13", "正社員", 320000, 1, 0)
    .run();
  await db
    .prepare("INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?)")
    .bind("procedure-seeded", "client-a", "employee-seeded", "social_insurance_acquisition", "collecting_info", "2027-01-13", now)
    .run();
  await db
    .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
    .bind(
      "draft-seeded",
      "procedure-seeded",
      "shaho-acquisition-v1",
      JSON.stringify({
        displayName: "佐藤花子",
        birthDate: "1988-03-21",
        gender: "女性",
        hiredOn: "2027-01-13",
        monthlyPayYen: 320000,
        employmentType: "正社員",
        pensionOrPersonalNumber: "987654321098",
        hasDependents: "なし",
      }),
      JSON.stringify({ errors: ["address"] }),
      "collecting_info",
    )
    .run();
  await db
    .prepare("INSERT INTO procedure_questions(id,procedure_case_id,field_key,question,answer,created_at) VALUES (?,?,?,?,?,?)")
    .bind("question-seeded", "procedure-seeded", "address", "住所を入力してください。", null, now)
    .run();
  return "procedure-seeded";
};

const answer = async (db: D1LikeDatabase, procedureId: string, answers: Record<string, string>) => {
  const response = await sendJson(db, `/api/procedures/${procedureId}/answer`, { answers }, clientHeader);
  expect(response.status).toBe(200);
};

const approve = async (db: D1LikeDatabase, procedureId: string) => {
  const response = await app.request(
    "/api/procedures/bulk-approve",
    {
      method: "POST",
      headers: { authorization: officeHeader, "content-type": "application/json", "X-Client-Id": "client-a" },
      body: JSON.stringify({ procedureCaseIds: [procedureId] }),
    },
    environmentFor(db),
  );
  expect(response.status).toBe(200);
};

describe("client procedure answers preserve office filing data through approval", () => {
  const answerCases: AnswerCase[] = [
    {
      name: "address, pensionOrPersonalNumber and hasDependents",
      employee: { ...completeEmployee, address: undefined, pensionOrPersonalNumber: undefined, hasDependents: undefined },
      answers: { address: "千葉県鴨川市", pensionOrPersonalNumber: "246813579024", hasDependents: "なし" },
      ageYears: 42,
    },
    {
      name: "monthlyPayYen",
      employee: { ...completeEmployee, monthlyPayYen: undefined },
      answers: { monthlyPayYen: "320000" },
      ageYears: 42,
    },
    {
      name: "birthDate",
      employee: { ...completeEmployee, birthDate: undefined },
      answers: { birthDate: "1984-06-17" },
      ageYears: 42,
    },
  ];

  it.each(answerCases)("keeps the complete procedure values after answering missing $name", async ({ employee, answers, ageYears }) => {
    const db = await seedDatabase();
    const completeProcedureId = await createAcquisition(db, completeEmployeeForCase(employee, answers, ageYears));
    const expected = await detail(db, completeProcedureId);
    const procedureId = await createAcquisition(db, employee);
    await answer(db, procedureId, answers);
    const actual = await detail(db, procedureId);
    expect(actual.detail.filing).toEqual(expected.detail.filing);
    expect(actual.deadline?.dueOn).toBe(expected.deadline?.dueOn);
    expect(actual.detail.deadlineRule).toEqual(expected.detail.deadlineRule);
    expect(actual.draft?.status).toBe(expected.draft?.status);
    expect(actual.procedureCase.status).toBe(expected.procedureCase.status);
    expect(typeof JSON.parse(actual.draft?.payloadJson ?? "{}").monthlyPayYen).toBe("number");
    await approve(db, procedureId);
    expect((await detail(db, procedureId)).procedureCase.status).toBe("submission_waiting");
  });

  it("derives the same filing data when a collecting procedure has only a stored draft and employee basics", async () => {
    const db = await seedDatabase();
    const completeProcedureId = await createAcquisition(db, completeEmployeeForCase({ birthDate: "1988-03-21", monthlyPayYen: 320000 }, {}, 38));
    const expected = await detail(db, completeProcedureId);
    const procedureId = await seedDraftWithoutDerivedData(db);
    await answer(db, procedureId, { address: "千葉県鴨川市", applicableInsurance: "健康保険・厚生年金保険・雇用保険" });
    const actual = await detail(db, procedureId);
    expect(actual.detail.filing).toEqual(expected.detail.filing);
    expect(actual.deadline?.dueOn).toBe(expected.deadline?.dueOn);
    expect(actual.detail.deadlineRule).toEqual(expected.detail.deadlineRule);
    expect(actual.draft?.status).toBe(expected.draft?.status);
    expect(typeof JSON.parse(actual.draft?.payloadJson ?? "{}").monthlyPayYen).toBe("number");
    await approve(db, procedureId);
    expect((await detail(db, procedureId)).procedureCase.status).toBe("submission_waiting");
  });

  it.each([
    { birthDate: "1988-03-21", ageYears: 38, hasCarePremium: false },
    { birthDate: "1980-03-21", ageYears: 46, hasCarePremium: true },
  ])("completes the portal join payload for an employee aged $ageYears at hire", async ({ birthDate, ageYears, hasCarePremium }) => {
    const db = await seedDatabase();
    const completeProcedureId = await createAcquisition(db, completeEmployeeForCase({ birthDate, monthlyPayYen: 320000 }, {}, ageYears));
    const expected = await detail(db, completeProcedureId);
    const portalEmployee = {
      displayName: "佐藤花子",
      hiredOn: "2027-01-13",
      employmentType: "正社員",
      birthDate,
      gender: "女性",
      monthlyPayYen: 320000,
    };
    expect(Object.keys(portalEmployee).sort()).toEqual(["birthDate", "displayName", "employmentType", "gender", "hiredOn", "monthlyPayYen"]);
    const procedureId = await createAcquisition(db, portalEmployee, clientHeader);
    await answer(db, procedureId, {
      address: "千葉県鴨川市",
      applicableInsurance: "健康保険・厚生年金保険・雇用保険",
      pensionOrPersonalNumber: "987654321098",
      hasDependents: "なし",
    });
    const actual = await detail(db, procedureId);
    expect(actual.detail.filing).toEqual(expected.detail.filing);
    expect(
      actual.detail.filing && (actual.detail.filing as { premiumBreakdown: Array<{ item: string }> }).premiumBreakdown.some(({ item }) => item === "care"),
    ).toBe(hasCarePremium);
    expect(actual.deadline?.dueOn).toBe(expected.deadline?.dueOn);
    expect(actual.draft?.status).toBe(expected.draft?.status);
    expect(actual.procedureCase.status).toBe(expected.procedureCase.status);
    expect(actual.detail.questions.filter(({ answer: questionAnswer }) => questionAnswer === null)).toEqual([]);
    expect(
      actual.detail.questions
        .filter(({ answer: questionAnswer }) => questionAnswer !== null)
        .every(({ answer: questionAnswer }) =>
          Object.values({
            address: "千葉県鴨川市",
            applicableInsurance: "健康保険・厚生年金保険・雇用保険",
            pensionOrPersonalNumber: "987654321098",
            hasDependents: "なし",
          }).includes(questionAnswer ?? ""),
        ),
    ).toBe(true);
    expect(typeof JSON.parse(actual.draft?.payloadJson ?? "{}").monthlyPayYen).toBe("number");
    await approve(db, procedureId);
    expect((await detail(db, procedureId)).procedureCase.status).toBe("submission_waiting");
  });

  it("collects a missing birth date without calculating premiums and completes after the client answers it", async () => {
    const db = await seedDatabase();
    const completeProcedureId = await createAcquisition(db, completeEmployee);
    const expected = await detail(db, completeProcedureId);
    const registrationWithoutAge = Object.fromEntries(Object.entries(completeEmployee).filter(([fieldKey]) => fieldKey !== "ageYears"));
    const procedureId = await createAcquisition(db, { ...registrationWithoutAge, birthDate: "" }, clientHeader);
    const collecting = await detail(db, procedureId);
    expect(collecting.procedureCase.status).toBe("collecting_info");
    expect(collecting.detail.filing).toBeNull();
    expect(collecting.detail.questions).toEqual(
      expect.arrayContaining([expect.objectContaining({ question: expect.stringContaining("生年月日"), answer: null })]),
    );
    await answer(db, procedureId, { birthDate: completeEmployee.birthDate });
    const completed = await detail(db, procedureId);
    expect(completed.detail.filing).toEqual(expected.detail.filing);
    expect(completed.deadline?.dueOn).toBe(expected.deadline?.dueOn);
    expect(completed.draft?.status).toBe(expected.draft?.status);
    expect(completed.procedureCase.status).toBe(expected.procedureCase.status);
  });

  it("returns unsupported_prefecture when a completed join uses a client prefecture without 県", async () => {
    const db = await seedDatabase();
    await db.prepare("UPDATE clients SET prefecture = ? WHERE id = ?").bind("千葉", "client-a").run();
    const procedureId = await createAcquisition(db, { ...completeEmployee, applicableInsurance: "" });
    const answered = await sendJson(
      db,
      `/api/procedures/${procedureId}/answer`,
      { answers: { applicableInsurance: completeEmployee.applicableInsurance } },
      officeHeader,
    );
    expect(answered.status).toBe(200);
    expect(await answered.json()).toMatchObject({ procedure: { status: "drafted" } });

    const detailResponse = await app.request(
      `/api/procedures/${procedureId}?clientId=client-a`,
      { headers: { authorization: officeHeader } },
      environmentFor(db),
    );
    expect(detailResponse.status).toBe(400);
    expect(await detailResponse.json()).toEqual({ error: "unsupported_prefecture", prefecture: "千葉" });
  });

  it("keeps a procedure in submission_waiting when the client answers after office approval", async () => {
    const db = await seedDatabase();
    const procedureId = await createAcquisition(db, completeEmployee);
    await approve(db, procedureId);
    expect((await detail(db, procedureId)).procedureCase.status).toBe("submission_waiting");
    await answer(db, procedureId, { birthDate: completeEmployee.birthDate });
    expect((await detail(db, procedureId)).procedureCase.status).toBe("submission_waiting");
  });
});
