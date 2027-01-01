import type { EmployeeListItem, EmployeeRepository } from "./adapter-interface/repository/employee-repository";

export type EmployeeListResult = { outcome: "success"; employees: EmployeeListItem[]; total: number };

export function employeeList(
  input: import("./adapter-interface/repository/employee-repository").EmployeeListCriteria | readonly string[],
  ports: { repository: EmployeeRepository },
): Promise<EmployeeListResult> {
  if (Array.isArray(input)) {
    const clientIds = input as readonly string[];
    return ports.repository.list(clientIds).then((employees) => ({ outcome: "success", employees, total: employees.length }));
  }
  const criteria = input as import("./adapter-interface/repository/employee-repository").EmployeeListCriteria;
  return ports.repository.list(criteria).then((result) => ({ outcome: "success", employees: result.records, total: result.total }));
}
