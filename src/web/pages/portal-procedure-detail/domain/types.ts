export type PortalProcedureInformation = {
  fieldKey: string;
  label: string;
  format: "text" | "date" | "yen" | "masked";
  options: string[];
  value: string | null;
};
export type PortalProcedureDetail = {
  id: string;
  kind: string;
  status: string;
  clientName?: string;
  employeeName?: string;
  eventDate: string | null;
  deadlineRule: string | null;
  information: PortalProcedureInformation[];
};
