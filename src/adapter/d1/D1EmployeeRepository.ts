import type { EmployeeListCriteria, EmployeeListItem, EmployeeRepository } from "../../domain/usecase/adapter-interface/repository/employee-repository";

export class D1EmployeeRepository implements EmployeeRepository {
  constructor(private readonly db: D1Database) {}

  async list(criteria: EmployeeListCriteria): Promise<{ records: EmployeeListItem[]; total: number }>;
  async list(clientIds: readonly string[]): Promise<EmployeeListItem[]>;
  async list(criteria: EmployeeListCriteria | readonly string[]): Promise<{ records: EmployeeListItem[]; total: number } | EmployeeListItem[]> {
    if (Array.isArray(criteria)) {
      if (criteria.length === 0) return [];
      const result = await this.db
        .prepare(`SELECT id,client_id,display_name,hired_on,left_on,employment_type FROM employees WHERE client_id IN (${criteria.map(() => "?").join(",")})`)
        .bind(...criteria)
        .all<EmployeeDatabaseRecord>();
      return result.results.map(mapEmployee);
    }
    const pagedCriteria = criteria as EmployeeListCriteria;
    const pattern = `%${pagedCriteria.query}%`;
    const queryClause = pagedCriteria.query ? " AND display_name LIKE ?" : "";
    const parameters = pagedCriteria.query ? [pagedCriteria.clientId, pattern] : [pagedCriteria.clientId];
    const total = await this.db
      .prepare(`SELECT COUNT(*) AS total FROM employees WHERE client_id=?${queryClause}`)
      .bind(...parameters)
      .all<{ total: number }>();
    const rows = await this.db
      .prepare(
        `SELECT id,client_id,display_name,hired_on,left_on,employment_type FROM employees WHERE client_id=?${queryClause} ORDER BY ${pagedCriteria.order === "registered" ? "rowid DESC" : "display_name COLLATE NOCASE,id"} LIMIT ? OFFSET ?`,
      )
      .bind(...parameters, pagedCriteria.limit, pagedCriteria.offset)
      .all<EmployeeDatabaseRecord>();
    return { records: rows.results.map(mapEmployee), total: total.results[0]?.total ?? rows.results.length };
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
