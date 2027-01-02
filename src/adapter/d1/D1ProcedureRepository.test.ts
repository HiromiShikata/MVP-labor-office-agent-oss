import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { DraftEdit } from "../../domain/usecase/adapter-interface/repository/procedure-repository";
import { D1ProcedureRepository } from "./D1ProcedureRepository";

type SqlitePreparedStatement = {
  get(...parameters: unknown[]): unknown;
  all(...parameters: unknown[]): unknown[];
  run(...parameters: unknown[]): unknown;
};
type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): SqlitePreparedStatement; close(): void };
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
const migrationsDirectory = fileURLToPath(new URL("../../../migrations", import.meta.url));

function createMigratedD1(): { database: SqliteDatabase; d1: D1Database } {
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrationsDirectory)
    .filter((name) => name.endsWith(".sql"))
    .sort()) {
    database.exec(readFileSync(`${migrationsDirectory}/${name}`, "utf8"));
  }
  const prepare = (sql: string) => {
    let parameters: unknown[] = [];
    const statement = {
      bind(...values: unknown[]) {
        parameters = values;
        return statement;
      },
      async run() {
        return { success: true, results: [], meta: database.prepare(sql).run(...parameters) };
      },
      async first<T>() {
        return (database.prepare(sql).get(...parameters) ?? null) as T | null;
      },
      async all<T>() {
        return { results: database.prepare(sql).all(...parameters) as T[] };
      },
    };
    return statement;
  };
  const d1 = {
    prepare,
    async batch(statements: Array<{ run(): Promise<unknown> }>) {
      database.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) results.push(await statement.run());
        database.exec("COMMIT");
        return results;
      } catch (error) {
        database.exec("ROLLBACK");
        throw error;
      }
    },
  } as unknown as D1Database;
  return { database, d1 };
}

function seedResignationProcedure(database: SqliteDatabase): void {
  database.exec(`
    INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES('editor-1',NULL,'editor@example.test','','SuperAdmin','2026-01-01T00:00:00Z');
    INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at) VALUES('client-1','架空株式会社','東京都','架空市','サービス業','10-29','2026-01-01T00:00:00Z');
    INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES('employee-1','client-1','架空花子','2024-04-01',NULL,'full_time',250000,1,1);
    INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('procedure-1','client-1','employee-1','social_insurance_loss','drafted','2026-11-30','2026-12-20T00:00:00Z');
    INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES('draft-1','procedure-1','1','{"leaveDate":"2026-11-30"}','{"errors":[]}','drafted');
    INSERT INTO deadlines(id,procedure_case_id,due_on,status) VALUES('deadline-1','procedure-1','2026-12-06','open');
  `);
}

function resignationEdit(overrides: Partial<DraftEdit> = {}): DraftEdit {
  return {
    procedureCaseId: "procedure-1",
    employeeId: "employee-1",
    payload: JSON.stringify({ displayName: "架空花子", applicableInsurance: "健康保険・厚生年金保険", leaveDate: "2026-12-31", lossDate: "2027-01-01" }),
    deadlineOn: "2027-01-06",
    leftOnUpdate: "2026-12-31",
    employee: {
      displayName: "架空花子",
      hiredOn: "2024-04-01",
      employmentType: "full_time",
      monthlyPayYen: 250000,
      socialInsurance: 1,
      employmentInsurance: 1,
    },
    editedBy: "editor-1",
    editedAt: "2027-01-02T01:00:00Z",
    ...overrides,
  };
}

function readState(database: SqliteDatabase) {
  return {
    draft: database.prepare("SELECT payload_json,edited_by,edited_at FROM application_drafts WHERE id='draft-1'").get(),
    deadline: database.prepare("SELECT due_on FROM deadlines WHERE id='deadline-1'").get(),
    procedure: database.prepare("SELECT event_date FROM procedure_cases WHERE id='procedure-1'").get(),
    employee: database.prepare("SELECT left_on FROM employees WHERE id='employee-1'").get(),
  };
}

describe("D1ProcedureRepository.editDraft", () => {
  it("saves the draft, deadline, procedure event date and employee leave date in one write", async () => {
    const { database, d1 } = createMigratedD1();
    seedResignationProcedure(database);

    const saved = await new D1ProcedureRepository(d1).editDraft(resignationEdit());

    expect(saved).not.toBeNull();
    expect(readState(database)).toEqual({
      draft: {
        payload_json: resignationEdit().payload,
        edited_by: "editor-1",
        edited_at: "2027-01-02T01:00:00Z",
      },
      deadline: { due_on: "2027-01-06" },
      procedure: { event_date: "2026-12-31" },
      employee: { left_on: "2026-12-31" },
    });
    database.close();
  }, 30000);

  it("keeps the employee leave date when the edit carries no leave date", async () => {
    const { database, d1 } = createMigratedD1();
    seedResignationProcedure(database);
    database.exec("UPDATE employees SET left_on='2026-06-30' WHERE id='employee-1'");

    await new D1ProcedureRepository(d1).editDraft(resignationEdit({ leftOnUpdate: null }));

    expect(readState(database).employee).toEqual({ left_on: "2026-06-30" });
    database.close();
  }, 30000);

  it.each([
    { name: "the draft", table: "application_drafts" },
    { name: "the deadline", table: "deadlines" },
    { name: "the procedure event date", table: "procedure_cases" },
    { name: "the employee leave date", table: "employees" },
  ])(
    "changes nothing when the write of $name fails",
    async ({ table }) => {
      const { database, d1 } = createMigratedD1();
      seedResignationProcedure(database);
      const before = readState(database);
      database.exec(`CREATE TRIGGER fail_write BEFORE UPDATE ON ${table} BEGIN SELECT RAISE(ABORT, 'injected write failure'); END;`);

      await expect(new D1ProcedureRepository(d1).editDraft(resignationEdit())).rejects.toThrow("injected write failure");

      expect(readState(database)).toEqual(before);
      database.close();
    },
    30000,
  );
  it("stores the validation errors of a draft created with missing fields", async () => {
    const { database, d1 } = createMigratedD1();
    seedResignationProcedure(database);
    database.exec(
      "INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES('procedure-2','client-1','employee-1','social_insurance_loss','drafted',NULL,'2026-12-20T00:00:00Z')",
    );
    const validationJson = JSON.stringify({ errors: ["applicableInsurance"] });

    await new D1ProcedureRepository(d1).createDraft({ id: "draft-2", procedureCaseId: "procedure-2", payload: "{}", validationJson });

    expect(database.prepare("SELECT validation_json FROM application_drafts WHERE id='draft-2'").get()).toEqual({ validation_json: validationJson });
    database.close();
  }, 30000);

  it("keeps the event date of a case whose edited payload carries no leave date", async () => {
    const { database, d1 } = createMigratedD1();
    seedResignationProcedure(database);

    await new D1ProcedureRepository(d1).editDraft(resignationEdit({ payload: JSON.stringify({ displayName: "架空花子" }), leftOnUpdate: null }));

    expect(readState(database).procedure).toEqual({ event_date: "2026-11-30" });
    database.close();
  }, 30000);
});
