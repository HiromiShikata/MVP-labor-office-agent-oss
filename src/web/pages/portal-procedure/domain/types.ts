export type PortalProcedureRecord = {
  id: string;
  kind: string;
  status: string;
  employeeName?: string;
  dueOn?: string | null;
};
export type PortalProcedureResponse = { procedures: PortalProcedureRecord[]; total: number };
