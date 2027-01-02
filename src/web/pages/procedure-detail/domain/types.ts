export type ProcedureDetailRecord = {
  id: string;
  clientId: string;
  kind: string;
  status: string;
};
export type ProcedureFilingRecord = {
  monthlyPayYen: number;
  health: { grade: number; standardRemunerationYen: number };
  pension: { grade: number; standardRemunerationYen: number } | null;
  premiumBreakdown: Array<{ item: "health" | "care" | "support" | "pension"; rate: number; employeeAmountYen: number }>;
};
export type ProcedureBasisRecord = { title: string; locator: string | null; body: string; sourceUrl: string };
export type ProcedureDetail = {
  clientName: string | null;
  employee: { displayName: string; ageYears: number | null; hiredOn: string | null; leaveDate: string | null } | null;
  filing: ProcedureFilingRecord | null;
  deadlineRule: string | null;
  basis: ProcedureBasisRecord[];
  questions: Array<{ question: string; answer: string | null }>;
};
export type ProcedureDraftFields = { fields: Record<string, string>; missingRequiredFields: string[] };
export type ProcedureDetailModel = {
  procedure: ProcedureDetailRecord;
  detail: ProcedureDetail;
  draft: ProcedureDraftFields;
  deadlineOn: string | null;
};
