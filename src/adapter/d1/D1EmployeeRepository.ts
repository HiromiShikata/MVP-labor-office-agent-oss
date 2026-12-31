import type { EmployeeListItem, EmployeeRepository } from "../../domain/usecase/adapter-interface/repository/employee-repository";
export class D1EmployeeRepository implements EmployeeRepository {
  constructor(private readonly db: D1Database) {}
  async list(clientIds: readonly string[]): Promise<EmployeeListItem[]> {
    if (clientIds.length === 0) return [];
    const result = await this.db
      .prepare(`SELECT id,client_id,display_name,hired_on,left_on,employment_type FROM employees WHERE client_id IN (${clientIds.map(() => "?").join(",")})`)
      .bind(...clientIds)
      .all<EmployeeDatabaseRecord>();
    return result.results.map(mapEmployee);
  }
}
type EmployeeDatabaseRecord = {
  id: string;
  client_id: string;
  display_name: string;
  hired_on: string | null;
  left_on: string | null;
  employment_type: string | null;
};
const mapEmployee = (row: EmployeeDatabaseRecord): EmployeeListItem => ({
  id: row.id,
  clientId: row.client_id,
  displayName: row.display_name,
  hiredOn: row.hired_on,
  leftOn: row.left_on,
  employmentType: row.employment_type,
});
