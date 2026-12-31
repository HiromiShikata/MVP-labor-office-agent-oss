import type { ProcedureRepository } from "../../domain/usecase/adapter-interface/repository/procedure-repository";
export class D1ProcedureRepository implements ProcedureRepository {
  constructor(private readonly db: D1Database) {}
  async createEmployee(employee: Parameters<ProcedureRepository["createEmployee"]>[0]) {
    await this.db
      .prepare(
        "INSERT INTO employees(id,client_id,display_name,hired_on,employment_type,monthly_pay_yen,social_insurance,employment_insurance) VALUES(?,?,?,?,?,?,?,?)",
      )
      .bind(
        employee.id,
        employee.clientId,
        employee.displayName,
        employee.hiredOn,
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
          .prepare(
            "INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) SELECT ?,?,?,NULL,'open' WHERE EXISTS(SELECT 1 FROM application_drafts WHERE id=?)",
          )
          .bind(draft.deadlineId, procedureCaseId, draft.deadlineOn, draft.id),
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
      .bind(record.id, record.procedureCaseId, "shaho-acquisition-v1", record.payload, JSON.stringify({ errors: [] }), "drafted")
      .run();
  }
  async list(clientId: string, status: string | null) {
    const result = await this.db
      .prepare(
        `SELECT id,client_id,employee_id,kind,status,event_date,created_at FROM procedure_cases WHERE ${status ? "client_id=? AND status=?" : "client_id=?"}`,
      )
      .bind(...(status ? [clientId, status] : [clientId]))
      .all<ProcedureRepositoryRecord>();
    return result.results.map(mapProcedure);
  }
  async find(id: string) {
    const row = await this.db
      .prepare("SELECT id,client_id,employee_id,kind,status,event_date,created_at FROM procedure_cases WHERE id=?")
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
          `UPDATE employees SET display_name=?,hired_on=?,employment_type=?,monthly_pay_yen=?,social_insurance=?,employment_insurance=? WHERE id=? AND EXISTS(${gateMarker})`,
        )
        .bind(
          edit.employee.displayName,
          edit.employee.hiredOn,
          edit.employee.employmentType,
          edit.employee.monthlyPayYen,
          edit.employee.socialInsurance,
          edit.employee.employmentInsurance,
          edit.employeeId,
          edit.procedureCaseId,
          edit.editedBy,
          edit.editedAt,
        ),
    ]);
    const draft = await this.findDraft(edit.procedureCaseId);
    return draft !== null && draft.editedBy === edit.editedBy && draft.editedAt === edit.editedAt ? draft : null;
  }
  async findStatus(id: string) {
    const row = await this.db.prepare("SELECT status,client_id FROM procedure_cases WHERE id=?").bind(id).first<{ status: string; client_id: string }>();
    return row ? mapStatus(row) : null;
  }
  async approve(id: string, timestamp: string) {
    await this.db.batch([
      this.db.prepare("UPDATE application_drafts SET status='approved',approved_by='office',approved_at=? WHERE procedure_case_id=?").bind(timestamp, id),
      this.db.prepare("UPDATE procedure_cases SET status='submission_waiting' WHERE id=?").bind(id),
    ]);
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
};
type DeadlineDatabaseRecord = { id: string; procedure_case_id: string; due_on: string; basis_evidence_id: string | null; status: string };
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
});
const mapStatus = (row: { status: string; client_id: string }) => ({ status: row.status, clientId: row.client_id });
