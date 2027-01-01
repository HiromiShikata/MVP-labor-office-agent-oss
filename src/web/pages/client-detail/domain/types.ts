export type ClientDetailRecord = { id: string; name: string; prefecture: string; municipality: string; industry: string; employeeBand: string };
export type ClientAttributes = Omit<ClientDetailRecord, "id">;
export type EmployeeRecord = {
  id: string;
  clientId: string;
  displayName: string;
  hiredOn: string | null;
  leftOn: string | null;
  employmentType: string | null;
};
export type ClientConsultationRecord = { id: string; subject: string; createdAt: string };
export type ClientProcedureRecord = { id: string; kind: string; dueOn: string | null };
export type ClientWorkRuleRecord = { id: string; version: string; effectiveOn: string; sourceName: string };
export type ClientGrantCandidateRecord = { id: string; courseName: string; unconfirmedRequirementCount: number };
export type ClientDetailModel = {
  client: ClientDetailRecord;
  employees: EmployeeRecord[];
  consultations: { records: ClientConsultationRecord[]; total: number };
  procedures: { records: ClientProcedureRecord[]; total: number };
  workRules: { records: ClientWorkRuleRecord[]; total: number };
  grantCandidates: ClientGrantCandidateRecord[];
};
export const CLIENT_DETAIL_TABS = [
  ["overview", "概要"],
  ["employees", "従業員"],
  ["consultations", "相談"],
  ["procedures", "手続き"],
  ["work-rules", "就業規則"],
  ["grants", "助成金"],
] as const;
export type ClientDetailTab = (typeof CLIENT_DETAIL_TABS)[number][0];
export const toClientDetailTab = (value: string | null): ClientDetailTab => CLIENT_DETAIL_TABS.find(([tab]) => tab === value)?.[0] ?? "overview";
