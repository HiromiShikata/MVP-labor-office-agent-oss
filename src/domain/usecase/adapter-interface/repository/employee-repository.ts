export type EmployeeListItem = {
  id: string;
  clientId: string;
  displayName: string;
  hiredOn: string | null;
  leftOn: string | null;
  employmentType: string | null;
};
export type EmployeeRepository = {
  list(clientIds: readonly string[]): Promise<EmployeeListItem[]>;
};
