import { describe, expect, it, vi } from "vitest";
import type { EmployeeRecord, EmployeeRepository } from "./adapter-interface/repository/employee-repository";
import { employeeList } from "./employee-list";

const employees: EmployeeRecord[] = [
  { id: "employee-1", clientId: "client-1", displayName: "Aiko Sato", hiredOn: "2024-04-01", leftOn: null, employmentType: "full_time" },
  { id: "employee-2", clientId: "client-1", displayName: "Ben Sato", hiredOn: "2025-04-01", leftOn: "2026-03-31", employmentType: "part_time" },
];

describe("employeeList", () => {
  it("returns the requested client's domain employee records and total", async () => {
    const repository: EmployeeRepository = { list: vi.fn().mockResolvedValue({ records: employees, total: 2 }) };

    await expect(employeeList({ clientId: "client-1", query: "sato", limit: 20, offset: 0 }, { repository })).resolves.toEqual({
      outcome: "success",
      employees,
      total: 2,
    });
    expect(repository.list).toHaveBeenCalledWith({ clientId: "client-1", query: "sato", limit: 20, offset: 0 });
  });

  it.each([
    { input: { clientId: "client-1", query: "", limit: 1, offset: 0 }, expected: { clientId: "client-1", query: "", limit: 1, offset: 0 } },
    { input: { clientId: "client-2", query: "BEN", limit: 100, offset: 4 }, expected: { clientId: "client-2", query: "BEN", limit: 100, offset: 4 } },
  ])("passes client scoping and pagination criteria to the repository", async ({ input, expected }) => {
    const repository: EmployeeRepository = { list: vi.fn().mockResolvedValue({ records: [], total: 0 }) };

    await employeeList(input, { repository });

    expect(repository.list).toHaveBeenCalledWith(expected);
  });
});
