export type ProcedureRecord = {
  id: string;
  clientId: string;
  employeeId: string | null;
  kind: string;
  status: string;
  eventDate: string | null;
  createdAt: string;
  employeeName?: string;
  clientName?: string;
  dueOn?: string | null;
  employeeHiredOn?: string | null;
};
export type DeadlineRecord = { id: string; procedureCaseId: string; dueOn: string; basisEvidenceId: string | null; status: string };
export type DraftRecord = {
  id: string;
  procedureCaseId: string;
  schemaVersion: string;
  payloadJson: string;
  validationJson: string;
  status: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  editedBy?: string | null;
  editedAt?: string | null;
};
export type DraftEmployeeFields = {
  displayName: string;
  hiredOn: string | null;
  employmentType: string | null;
  monthlyPayYen: number | null;
  socialInsurance: number;
  employmentInsurance: number;
};
export type DraftEdit = {
  procedureCaseId: string;
  employeeId: string | null;
  payload: string;
  deadlineOn: string;
  leftOnUpdate: string | null;
  employee: DraftEmployeeFields;
  editedBy: string;
  editedAt: string;
};
export type EmployeeRecord = {
  id: string;
  clientId: string;
  displayName: string;
  hiredOn: string | null;
  employmentType: string | null;
  monthlyPayYen: number | null;
  socialInsurance: number;
  employmentInsurance: number;
};
export type ProcedureQuestionRecord = { id: string; procedureCaseId: string; fieldKey: string; question: string; answer: string | null; createdAt: string };
export type ProcedureRepository = {
  createEmployee(employee: EmployeeRecord): Promise<void>;
  resumeEmployeeEvent(input: {
    procedureCaseId: string;
    employee: EmployeeRecord;
    draft?: { id: string; payload: string; deadlineId: string; deadlineOn: string };
  }): Promise<boolean>;
  createProcedure(procedure: ProcedureRecord): Promise<void>;
  createEmployeeEvent(event: { id: string; clientId: string; employeeId: string; kind: string; payload: string; createdAt: string }): Promise<void>;
  createDeadline(record: { id: string; procedureCaseId: string; dueOn: string }): Promise<void>;
  createDraft(record: {
    id: string;
    procedureCaseId: string;
    payload: string;
    status?: string;
    schemaVersion?: string;
    validationJson?: string;
  }): Promise<void>;
  list(clientId: string, status: string | null, kind?: string | null, dueWithin?: string | null): Promise<ProcedureRecord[]>;
  find(id: string): Promise<ProcedureRecord | null>;
  findDeadline(id: string): Promise<DeadlineRecord | null>;
  findDraft(id: string): Promise<DraftRecord | null>;
  findStatus(id: string): Promise<{ status: string; clientId: string } | null>;
  approve(id: string, timestamp: string, approvedBy: string): Promise<void>;
  createQuestion?(record: ProcedureQuestionRecord): Promise<void>;
  listQuestions?(procedureCaseId: string): Promise<ProcedureQuestionRecord[]>;
  answer(id: string, values: Record<string, unknown>, questionAnswers: Record<string, string>, status: string): Promise<void>;
  updateStatus(id: string, status: string): Promise<void>;
  findEmployee(id: string): Promise<(EmployeeRecord & { leftOn: string | null }) | null>;
  findJoinEventPayload(employeeId: string): Promise<string | null>;
  findClientPrefecture(clientId: string): Promise<string | null>;
  markEmployeeLeft(id: string, leftOn: string): Promise<void>;
  editDraft(edit: DraftEdit): Promise<DraftRecord | null>;
};
