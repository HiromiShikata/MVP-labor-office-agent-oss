import type { ClientRecord, ClientRepository } from "../../domain/usecase/adapter-interface/repository/client-repository";

export class D1ClientRepository implements ClientRepository {
  constructor(private readonly db: D1Database) {}

  async findTenantIdByClientId(clientId: string) {
    return (await this.db.prepare("SELECT tenant_id FROM clients WHERE id=?").bind(clientId).first<{ tenant_id: string | null }>())?.tenant_id ?? null;
  }

  async findByRegistrationDetails(input: Parameters<NonNullable<ClientRepository["findByRegistrationDetails"]>>[0]) {
    const row = await this.db
      .prepare(
        "SELECT id,name,prefecture,municipality,industry,employee_band FROM clients WHERE tenant_id IS ? AND name=? AND prefecture=? AND municipality=? AND industry=? AND employee_band=? LIMIT 1",
      )
      .bind(input.tenantId ?? null, input.name, input.prefecture, input.municipality, input.industry, input.employeeBand)
      .first<ClientDatabaseRecord>();
    return row ? mapClient(row) : null;
  }

  async list(criteria: Parameters<ClientRepository["list"]>[0]) {
    if (criteria.clientIds?.length === 0) return { records: [], total: 0 };
    const conditions: string[] = [];
    const parameters: unknown[] = [];
    if (criteria.query) {
      const pattern = `%${criteria.query}%`;
      conditions.push("(name LIKE ? OR prefecture LIKE ? OR municipality LIKE ? OR industry LIKE ?)");
      parameters.push(pattern, pattern, pattern, pattern);
    }
    if (criteria.clientIds) {
      conditions.push(`id IN (${criteria.clientIds.map(() => "?").join(",")})`);
      parameters.push(...criteria.clientIds);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    const total = await this.db
      .prepare(`SELECT COUNT(*) AS total FROM clients${where}`)
      .bind(...parameters)
      .all<{ total: number }>();
    const rows = await this.db
      .prepare(`SELECT id,name,prefecture,municipality,industry,employee_band FROM clients${where} ORDER BY name COLLATE NOCASE,id LIMIT ? OFFSET ?`)
      .bind(...parameters, criteria.limit, criteria.offset)
      .all<ClientDatabaseRecord>();
    return { records: rows.results.map(mapClient), total: total.results[0]?.total ?? rows.results.length };
  }

  async update(input: Parameters<NonNullable<ClientRepository["update"]>>[0]) {
    await this.db
      .prepare("UPDATE clients SET name=?,prefecture=?,municipality=?,industry=?,employee_band=? WHERE id=?")
      .bind(input.name, input.prefecture, input.municipality, input.industry, input.employeeBand, input.id)
      .run();
    return this.find(input.id);
  }

  async find(id: string) {
    const row = await this.db
      .prepare("SELECT id,name,prefecture,municipality,industry,employee_band FROM clients WHERE id=?")
      .bind(id)
      .first<ClientDatabaseRecord>();
    return row ? mapClient(row) : null;
  }

  async register(input: Parameters<NonNullable<ClientRepository["register"]>>[0]) {
    const result = await this.db
      .prepare("INSERT OR IGNORE INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES(?,?,?,?,?,?,?,?)")
      .bind(input.id, input.name, input.prefecture, input.municipality, input.industry, input.employeeBand, new Date().toISOString(), input.tenantId ?? null)
      .run();
    const record = await this.find(input.id);
    return { record: record ?? input, created: result.meta?.changes !== 0 };
  }
}

type ClientDatabaseRecord = {
  id: string;
  name: string;
  prefecture: string;
  municipality: string;
  industry: string;
  employee_band: string;
};

const mapClient = (row: ClientDatabaseRecord): ClientRecord => ({
  id: row.id,
  name: row.name,
  prefecture: row.prefecture,
  municipality: row.municipality,
  industry: row.industry,
  employeeBand: row.employee_band,
});
