import type { EmployeeListItem, EmployeeRepository } from "./adapter-interface/repository/employee-repository";
export type EmployeeListResult = { outcome: "success"; employees: EmployeeListItem[] };
export const employeeList = (input: { clientIds: readonly string[] }, ports: { repository: EmployeeRepository }): Promise<EmployeeListResult> =>
  ports.repository.list(input.clientIds).then((employees) => ({ outcome: "success", employees }));
