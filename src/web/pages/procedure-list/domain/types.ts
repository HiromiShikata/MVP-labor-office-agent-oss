export type ProcedureListRecord = {
  id: string;
  clientId: string;
  employeeId: string | null;
  employeeName?: string;
  clientName?: string;
  dueOn?: string | null;
  kind: string;
  status: string;
  eventDate: string | null;
  createdAt: string;
};
export type ProcedureListResponse = { procedures: ProcedureListRecord[]; total: number };
