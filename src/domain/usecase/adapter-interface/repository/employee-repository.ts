export type EmployeeListItem = {
  id: string;
  clientId: string;
  displayName: string;
  hiredOn: string | null;
  leftOn: string | null;
  employmentType: string | null;
};

export type EmployeeRecord = EmployeeListItem;
export type EmployeeListOrder = "name" | "registered";
export type EmployeeListCriteria = { clientId: string; query: string; limit: number; offset: number; order?: EmployeeListOrder };

export type EmployeeRepository = {
  list(criteria: EmployeeListCriteria): Promise<{ records: EmployeeListItem[]; total: number }>;
  list(clientIds: readonly string[]): Promise<EmployeeListItem[]>;
};
