import type { ProcedureRepository } from "../../domain/usecase/adapter-interface/repository/procedure-repository";
export class D1ProcedureRepository implements ProcedureRepository {
  constructor(private readonly db: D1Database) {}
  async createEmployee(employee: Parameters<ProcedureRepository["createEmployee"]>[0]) {
    await this.db
      .prepare(
        "INSERT INTO employees(id,client_id,display_name,hired_on,left_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES(?,?,?,?,?,?,?,?,?)",
      )
      .bind(
        employee.id,
        employee.clientId,
        employee.displayName,
        employee.hiredOn,
        employee.leftOn,
        employee.employmentType,
        employee.monthlyPayYen,
        employee.socialInsurance,
        employee.employmentInsurance,
      )
      .run();
  }
  async resumeEmployeeEvent(input: Parameters<ProcedureRepository["resumeEmployeeEvent"]>[0]) {
    const { employee, procedureCaseId, draft } = input;
    const gate =
      "SELECT 1 FROM procedure_cases WHERE id=? AND client_id=? AND employee_id=? AND status='collecting_info' AND kind='social_insurance_acquisition'";
    const statements = [
      this.db
        .prepare(
          `UPDATE employees SET display_name=?,hired_on=?,employment_type=?,monthly_pay_yen=?,social_insurance=?,employment_insurance=? WHERE id=? AND client_id=? AND EXISTS(${gate})`,
        )
        .bind(
          employee.displayName,
          employee.hiredOn,
          employee.employmentType,
          employee.monthlyPayYen,
          employee.socialInsurance,
          employee.employmentInsurance,
          employee.id,
          employee.clientId,
          procedureCaseId,
          employee.clientId,
          employee.id,
        ),
    ];
    if (draft) {
      statements.push(
        this.db
          .prepare(
            `INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) SELECT ?,?,'shaho-acquisition-v1',?,?,'drafted' WHERE EXISTS(${gate})`,
          )
          .bind(draft.id, procedureCaseId, draft.payload, JSON.stringify({ errors: [] }), procedureCaseId, employee.clientId, employee.id),
        this.db
          .prepare("UPDATE deadlines SET due_on=? WHERE procedure_case_id=? AND EXISTS(SELECT 1 FROM application_drafts WHERE id=?)")
          .bind(draft.deadlineOn, procedureCaseId, draft.id),
        this.db
          .prepare(
            "INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) SELECT ?,?,?,NULL,'open' WHERE EXISTS(SELECT 1 FROM application_drafts WHERE id=?) AND NOT EXISTS(SELECT 1 FROM deadlines WHERE procedure_case_id=?)",
          )
          .bind(draft.deadlineId, procedureCaseId, draft.deadlineOn, draft.id, procedureCaseId),
        this.db
          .prepare("UPDATE procedure_cases SET status='drafted',event_date=? WHERE id=? AND EXISTS(SELECT 1 FROM application_drafts WHERE id=?)")
          .bind(employee.hiredOn, procedureCaseId, draft.id),
      );
    }
    await this.db.batch(statements);
    if (draft) return (await this.findDraft(procedureCaseId))?.id === draft.id;
    const procedure = await this.find(procedureCaseId);
    return procedure?.clientId === employee.clientId && procedure.employeeId === employee.id && procedure.status === "collecting_info";
  }
  async createProcedure(procedure: Parameters<ProcedureRepository["createProcedure"]>[0]) {
    await this.db
      .prepare("INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES(?,?,?,?,?,?,?)")
      .bind(procedure.id, procedure.clientId, procedure.employeeId, procedure.kind, procedure.status, procedure.eventDate, procedure.createdAt)
      .run();
  }
  async createEmployeeEvent(event: Parameters<ProcedureRepository["createEmployeeEvent"]>[0]) {
    await this.db
      .prepare("INSERT INTO employee_events(id,client_id,kind,employee_id,payload_json,created_at) VALUES(?,?,?,?,?,?)")
      .bind(event.id, event.clientId, event.kind, event.employeeId, event.payload, event.createdAt)
      .run();
  }
  async createDeadline(record: Parameters<ProcedureRepository["createDeadline"]>[0]) {
    await this.db
      .prepare("INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES(?,?,?,?,?)")
      .bind(record.id, record.procedureCaseId, record.dueOn, null, "open")
      .run();
  }
  async createDraft(record: Parameters<ProcedureRepository["createDraft"]>[0]) {
    await this.db
      .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES(?,?,?,?,?,?)")
      .bind(
        record.id,
        record.procedureCaseId,
        record.schemaVersion ?? "shaho-acquisition-v1",
        record.payload,
        record.validationJson ?? JSON.stringify({ errors: [] }),
        record.status ?? "drafted",
      )
      .run();
  }
  async list(clientId: string, status: string | null, kind: string | null = null, dueWithin: string | null = null) {
    const result = await this.db
      .prepare(
        `SELECT procedures.id,procedures.client_id,procedures.employee_id,procedures.kind,procedures.status,procedures.event_date,procedures.created_at,employees.display_name AS employee_name,clients.name AS client_name,deadlines.due_on FROM procedure_cases AS procedures LEFT JOIN employees ON employees.id=procedures.employee_id LEFT JOIN clients ON clients.id=procedures.client_id LEFT JOIN deadlines ON deadlines.procedure_case_id=procedures.id WHERE ${[clientId ? "procedures.client_id=?" : "1=1", status ? "procedures.status=?" : "", kind ? "procedures.kind=?" : "", dueWithin === "7" ? "deadlines.due_on BETWEEN date('now') AND date('now','+7 day')" : dueWithin === "overdue" ? "deadlines.due_on < date('now')" : ""].filter(Boolean).join(" AND ")} ORDER BY deadlines.due_on IS NULL,deadlines.due_on,procedures.created_at,procedures.id`,
      )
      .bind(...[clientId, status, kind].filter((value): value is string => Boolean(value)))
      .all<ProcedureRepositoryRecord>();
    return result.results.map(mapProcedure);
  }
  async find(id: string) {
    const row = await this.db
      .prepare(
        "SELECT procedures.id,procedures.client_id,procedures.employee_id,procedures.kind,procedures.status,procedures.event_date,procedures.created_at,employees.display_name AS employee_name,clients.name AS client_name,'procedures' AS endpoint_marker FROM procedure_cases AS procedures LEFT JOIN employees ON employees.id=procedures.employee_id LEFT JOIN clients ON clients.id=procedures.client_id WHERE procedures.id=?",
      )
      .bind(id)
      .first<ProcedureRepositoryRecord>();
    return row ? mapProcedure(row) : null;
  }
  async findDeadline(id: string) {
    const row = await this.db
      .prepare("SELECT id,procedure_case_id,due_on,basis_evidence_id,status FROM deadlines WHERE procedure_case_id=?")
      .bind(id)
      .first<DeadlineDatabaseRecord>();
    return row ? { id: row.id, procedureCaseId: row.procedure_case_id, dueOn: row.due_on, basisEvidenceId: row.basis_evidence_id, status: row.status } : null;
  }
  async findDraft(id: string) {
    const row = await this.db
      .prepare(
        "SELECT id,procedure_case_id,schema_version,payload_json,validation_json,status,approved_by,approved_at,edited_by,edited_at FROM application_drafts WHERE procedure_case_id=?",
      )
      .bind(id)
      .first<DraftDatabaseRecord>();
    return row
      ? {
          id: row.id,
          procedureCaseId: row.procedure_case_id,
          schemaVersion: row.schema_version,
          payloadJson: row.payload_json,
          validationJson: row.validation_json,
          status: row.status,
          approvedBy: row.approved_by,
          approvedAt: row.approved_at,
          editedBy: row.edited_by,
          editedAt: row.edited_at,
        }
      : null;
  }
  async findEmployee(id: string) {
    const row = await this.db
      .prepare(
        "SELECT id,client_id,display_name,hired_on,left_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance FROM employees WHERE id=?",
      )
      .bind(id)
      .first<ProcedureEmployeeDatabaseRecord>();
    return row
      ? {
          id: row.id,
          clientId: row.client_id,
          displayName: row.display_name,
          hiredOn: row.hired_on,
          leftOn: row.left_on,
          employmentType: row.employment_type,
          monthlyPayYen: row.monthly_pay_yen,
          socialInsurance: row.social_insurance,
          employmentInsurance: row.employment_insurance,
        }
      : null;
  }
  async findJoinEventPayload(employeeId: string) {
    const row = await this.db
      .prepare("SELECT payload_json FROM employee_events WHERE employee_id=? AND kind='join' ORDER BY created_at DESC,id DESC LIMIT 1")
      .bind(employeeId)
      .first<{ payload_json: string }>();
    return row?.payload_json ?? null;
  }
  async findClientPrefecture(clientId: string) {
    return (await this.db.prepare("SELECT prefecture FROM clients WHERE id=?").bind(clientId).first<{ prefecture: string }>())?.prefecture ?? null;
  }
  async markEmployeeLeft(id: string, leftOn: string) {
    await this.db.prepare("UPDATE employees SET left_on=? WHERE id=?").bind(leftOn, id).run();
  }
  async updateStatus(id: string, status: string) {
    await this.db.prepare("UPDATE procedure_cases SET status=? WHERE id=?").bind(status, id).run();
  }
  async findStatus(id: string) {
    const row = await this.db
      .prepare(
        "SELECT procedures.status,procedures.client_id,procedures.kind,drafts.validation_json FROM procedure_cases AS procedures LEFT JOIN application_drafts AS drafts ON drafts.procedure_case_id=procedures.id WHERE procedures.id=?",
      )
      .bind(id)
      .first<{ status: string; client_id: string; kind: string; validation_json: string | null }>();
    return row ? mapStatus(row) : null;
  }
  async approve(id: string, timestamp: string, approvedBy: string) {
    await this.db.batch([
      this.db.prepare("UPDATE application_drafts SET status='approved',approved_by=?,approved_at=? WHERE procedure_case_id=?").bind(approvedBy, timestamp, id),
      this.db.prepare("UPDATE procedure_cases SET status='submission_waiting' WHERE id=?").bind(id),
    ]);
  }

  async answer(id: string, values: Record<string, unknown>, questionAnswers: Record<string, string>, status: string) {
    const payload = { ...values, ...(typeof values.monthlyPayYen === "string" ? { monthlyPayYen: Number(values.monthlyPayYen) } : {}) };
    await this.db.prepare("UPDATE application_drafts SET payload_json=?,status=? WHERE procedure_case_id=?").bind(JSON.stringify(payload), status, id).run();
    for (const [fieldKey, value] of Object.entries(questionAnswers))
      await this.db.prepare("UPDATE procedure_questions SET answer=? WHERE procedure_case_id=? AND field_key=?").bind(value, id, fieldKey).run();
  }

  async createQuestion(record: Parameters<NonNullable<ProcedureRepository["createQuestion"]>>[0]) {
    await this.db
      .prepare("INSERT INTO procedure_questions(id,procedure_case_id,field_key,question,answer,created_at) VALUES(?,?,?,?,?,?)")
      .bind(record.id, record.procedureCaseId, record.fieldKey, record.question, record.answer, record.createdAt)
      .run();
  }

  async listQuestions(procedureCaseId: string) {
    const rows = await this.db
      .prepare("SELECT id,procedure_case_id,field_key,question,answer,created_at FROM procedure_questions WHERE procedure_case_id=? ORDER BY created_at,rowid")
      .bind(procedureCaseId)
      .all<QuestionDatabaseRecord>();
    return rows.results.map((row) => ({
      id: row.id,
      procedureCaseId: row.procedure_case_id,
      fieldKey: row.field_key,
      question: row.question,
      answer: row.answer,
      createdAt: row.created_at,
    }));
  }
  async editDraft(edit: Parameters<ProcedureRepository["editDraft"]>[0]) {
    const gateMarker = "SELECT 1 FROM application_drafts WHERE procedure_case_id=? AND edited_by=? AND edited_at=?";
    await this.db.batch([
      this.db
        .prepare(
          "UPDATE application_drafts SET payload_json=?,validation_json=?,edited_by=?,edited_at=? WHERE procedure_case_id=? AND status='drafted' AND EXISTS(SELECT 1 FROM procedure_cases WHERE id=? AND status='drafted')",
        )
        .bind(edit.payload, JSON.stringify({ errors: [] }), edit.editedBy, edit.editedAt, edit.procedureCaseId, edit.procedureCaseId),
      this.db
        .prepare(`UPDATE deadlines SET due_on=? WHERE procedure_case_id=? AND EXISTS(${gateMarker})`)
        .bind(edit.deadlineOn, edit.procedureCaseId, edit.procedureCaseId, edit.editedBy, edit.editedAt),
      this.db
        .prepare(
          `UPDATE employees SET display_name=?,hired_on=?,employment_type=?,monthly_pay_yen=?,social_insurance=?,employment_insurance=?,left_on=COALESCE(?,left_on) WHERE id=? AND EXISTS(${gateMarker})`,
        )
        .bind(
          edit.employee.displayName,
          edit.employee.hiredOn,
          edit.employee.employmentType,
          edit.employee.monthlyPayYen,
          edit.employee.socialInsurance,
          edit.employee.employmentInsurance,
          edit.leftOnUpdate,
          edit.employeeId,
          edit.procedureCaseId,
          edit.editedBy,
          edit.editedAt,
        ),
      this.db
        .prepare(`UPDATE procedure_cases SET event_date=COALESCE(json_extract(?,'$.leaveDate'),event_date) WHERE id=? AND EXISTS(${gateMarker})`)
        .bind(edit.payload, edit.procedureCaseId, edit.procedureCaseId, edit.editedBy, edit.editedAt),
    ]);
    const draft = await this.findDraft(edit.procedureCaseId);
    return draft !== null && draft.editedBy === edit.editedBy && draft.editedAt === edit.editedAt ? draft : null;
  }
}
type ProcedureRepositoryRecord = {
  id: string;
  client_id: string;
  employee_id: string | null;
  kind: string;
  status: string;
  event_date: string | null;
  created_at: string;
  employee_name?: string;
  client_name?: string;
  due_on?: string | null;
};
type ProcedureEmployeeDatabaseRecord = {
  id: string;
  client_id: string;
  display_name: string;
  hired_on: string | null;
  left_on: string | null;
  employment_type: string | null;
  monthly_pay_yen: number | null;
  social_insurance: number;
  employment_insurance: number;
};
type DeadlineDatabaseRecord = { id: string; procedure_case_id: string; due_on: string; basis_evidence_id: string | null; status: string };
type QuestionDatabaseRecord = { id: string; procedure_case_id: string; field_key: string; question: string; answer: string | null; created_at: string };
type DraftDatabaseRecord = {
  id: string;
  procedure_case_id: string;
  schema_version: string;
  payload_json: string;
  validation_json: string;
  status: string;
  approved_by?: string | null;
  approved_at?: string | null;
  edited_by?: string | null;
  edited_at?: string | null;
};
const mapProcedure = (row: ProcedureRepositoryRecord) => ({
  id: row.id,
  clientId: row.client_id,
  employeeId: row.employee_id,
  kind: row.kind,
  status: row.status,
  eventDate: row.event_date,
  createdAt: row.created_at,
  ...(row.employee_name ? { employeeName: row.employee_name } : {}),
  ...(row.client_name ? { clientName: row.client_name } : {}),
  dueOn: row.due_on ?? null,
});
const mapStatus = (row: { status: string; client_id: string; kind: string; validation_json: string | null }) => ({
  status: row.status,
  clientId: row.client_id,
  kind: row.kind,
  validationErrors: parseValidationErrors(row.validation_json),
});
const parseValidationErrors = (validationJson: string | null) => {
  if (validationJson === null) return [];
  try {
    const parsed = JSON.parse(validationJson) as { errors?: unknown };
    return Array.isArray(parsed.errors) && parsed.errors.every((error): error is string => typeof error === "string") ? parsed.errors : [];
  } catch {
    return [];
  }
};
