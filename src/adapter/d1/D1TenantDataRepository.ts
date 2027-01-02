import type { TenantContract } from "../../domain/tenant/tenant-retention";
import type { TenantDataExport, TenantDataRepository } from "../../domain/usecase/adapter-interface/repository/tenant-data-repository";

type TenantRow = { id: string; name: string; created_at: string; contract_ended_at: string | null };
type TenantTableQuery = { name: string; sql: string };
type QueryRows<T> = { results: T[] | T };

const queryResults = <T>(rows: QueryRows<T>): T[] => (Array.isArray(rows.results) ? rows.results : [rows.results]);

const tenantTableQueries: TenantTableQuery[] = [
  { name: "tenants", sql: "SELECT id,name,created_at,contract_ended_at FROM tenants WHERE id=?" },
  { name: "users", sql: "SELECT id,tenant_id,email,role,created_at FROM users WHERE tenant_id=?" },
  { name: "roles", sql: "SELECT id,tenant_id,name,created_at FROM roles WHERE tenant_id=?" },
  { name: "role_scopes", sql: "SELECT role_scopes.* FROM role_scopes JOIN roles ON roles.id=role_scopes.role_id WHERE roles.tenant_id=?" },
  { name: "user_roles", sql: "SELECT user_roles.* FROM user_roles JOIN users ON users.id=user_roles.user_id WHERE users.tenant_id=?" },
  { name: "user_clients", sql: "SELECT user_clients.* FROM user_clients JOIN users ON users.id=user_clients.user_id WHERE users.tenant_id=?" },
  { name: "audit_events", sql: "SELECT audit_events.* FROM audit_events WHERE tenant_id=?" },
  { name: "organizations", sql: "SELECT organizations.* FROM organizations WHERE tenant_id=?" },
  {
    name: "organization_memberships",
    sql: "SELECT organization_memberships.* FROM organization_memberships JOIN users ON users.id=organization_memberships.user_id WHERE users.tenant_id=?",
  },
  {
    name: "organization_view_grants",
    sql: "SELECT organization_view_grants.* FROM organization_view_grants JOIN users ON users.id=organization_view_grants.user_id WHERE users.tenant_id=?",
  },
  { name: "tenant_settings", sql: "SELECT tenant_id,notification_email,consultation_auto_answer FROM tenant_settings WHERE tenant_id=?" },
  {
    name: "tenant_sso_connections",
    sql: "SELECT tenant_id,provider,client_id,microsoft_tenant_id,allowed_email_domain,updated_at FROM tenant_sso_connections WHERE tenant_id=?",
  },
  {
    name: "terms_consents",
    sql: "SELECT c.tenant_id,c.user_id,v.kind,v.name,c.consented_at AS consentedAt FROM terms_consents c JOIN terms_versions v ON v.id=c.terms_version_id WHERE c.tenant_id=?",
  },
  { name: "clients", sql: "SELECT clients.* FROM clients WHERE tenant_id=?" },
  { name: "employees", sql: "SELECT employees.* FROM employees JOIN clients ON clients.id=employees.client_id WHERE clients.tenant_id=?" },
  {
    name: "employee_events",
    sql: "SELECT employee_events.* FROM employee_events JOIN clients ON clients.id=employee_events.client_id WHERE clients.tenant_id=?",
  },
  { name: "consents", sql: "SELECT consents.* FROM consents JOIN clients ON clients.id=consents.client_id WHERE clients.tenant_id=?" },
  {
    name: "procedure_questions",
    sql: "SELECT procedure_questions.* FROM procedure_questions JOIN procedure_cases ON procedure_cases.id=procedure_questions.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
  },
  { name: "work_rules", sql: "SELECT work_rules.* FROM work_rules JOIN clients ON clients.id=work_rules.client_id WHERE clients.tenant_id=?" },
  { name: "consultations", sql: "SELECT consultations.* FROM consultations JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?" },
  {
    name: "consultation_messages",
    sql: "SELECT consultation_messages.* FROM consultation_messages JOIN consultations ON consultations.id=consultation_messages.consultation_id JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "answers",
    sql: "SELECT answers.* FROM answers JOIN consultations ON consultations.id=answers.consultation_id JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "agent_runs",
    sql: "SELECT agent_runs.* FROM agent_runs LEFT JOIN consultations ON consultations.id=agent_runs.consultation_id LEFT JOIN procedure_cases ON procedure_cases.id=agent_runs.procedure_case_id LEFT JOIN clients consultation_clients ON consultation_clients.id=consultations.client_id LEFT JOIN clients procedure_clients ON procedure_clients.id=procedure_cases.client_id WHERE consultation_clients.tenant_id=? OR procedure_clients.tenant_id=?",
  },
  {
    name: "procedure_cases",
    sql: "SELECT procedure_cases.* FROM procedure_cases JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "deadlines",
    sql: "SELECT deadlines.* FROM deadlines JOIN procedure_cases ON procedure_cases.id=deadlines.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "application_drafts",
    sql: "SELECT application_drafts.* FROM application_drafts JOIN procedure_cases ON procedure_cases.id=application_drafts.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "subsidy_candidates",
    sql: "SELECT subsidy_candidates.* FROM subsidy_candidates JOIN clients ON clients.id=subsidy_candidates.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "grant_candidates",
    sql: "SELECT grant_candidates.* FROM grant_candidates JOIN clients ON clients.id=grant_candidates.client_id WHERE clients.tenant_id=?",
  },
  {
    name: "tenant_evidence_materials",
    sql: "SELECT tenant_evidence_materials.* FROM tenant_evidence_materials WHERE tenant_id=?",
  },
];

const tenantContract = (row: TenantRow): TenantContract => ({
  id: row.id,
  name: row.name,
  createdAt: row.created_at,
  contractEndedAt: row.contract_ended_at,
});

export class D1TenantDataRepository implements TenantDataRepository {
  constructor(private readonly db: D1Database) {}

  async findTenantContract(tenantId: string): Promise<TenantContract | null> {
    const row = await this.db.prepare("SELECT id,name,created_at,contract_ended_at FROM tenants WHERE id=?").bind(tenantId).first<TenantRow>();
    return row === null ? null : tenantContract(row);
  }

  async listTenantIdsWithContractEnded(): Promise<string[]> {
    const rows = await this.db.prepare("SELECT id FROM tenants WHERE contract_ended_at IS NOT NULL").bind().all<{ id: string }>();
    return queryResults(rows).map((row) => row.id);
  }

  async exportTenantData(tenantId: string, exportedAt: string): Promise<TenantDataExport> {
    const row = await this.db.prepare("SELECT id,name,created_at,contract_ended_at FROM tenants WHERE id=?").bind(tenantId).first<TenantRow>();
    if (row === null) throw new Error(`Tenant not found: ${tenantId}`);
    const tables: Record<string, Record<string, unknown>[]> = {};
    for (const query of tenantTableQueries) {
      const values = query.name === "agent_runs" ? [tenantId, tenantId] : [tenantId];
      const rows = await this.db
        .prepare(query.sql)
        .bind(...values)
        .all<Record<string, unknown>>();
      tables[query.name] = queryResults(rows);
    }
    return { exportedAt, tenant: tenantContract(row), tables, consents: tables.terms_consents } as TenantDataExport & { consents: Record<string, unknown>[] };
  }

  async deleteTenantData(tenantId: string): Promise<void> {
    const statements = [
      "DELETE FROM user_sessions WHERE user_id IN (SELECT id FROM users WHERE tenant_id=?)",
      "DELETE FROM tenant_sso_login_attempts WHERE tenant_id=?",
      "DELETE FROM role_scopes WHERE role_id IN (SELECT id FROM roles WHERE tenant_id=?)",
      "DELETE FROM user_roles WHERE user_id IN (SELECT id FROM users WHERE tenant_id=?)",
      "DELETE FROM user_clients WHERE user_id IN (SELECT id FROM users WHERE tenant_id=?) OR client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM audit_events WHERE tenant_id=?",
      "DELETE FROM tenant_sso_connections WHERE tenant_id=?",
      "DELETE FROM terms_consents WHERE tenant_id=?",
      "DELETE FROM consents WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "INSERT INTO consultation_messages_fts(consultation_messages_fts, rowid, body) SELECT 'delete', consultation_messages.rowid, consultation_messages.body FROM consultation_messages WHERE consultation_messages.consultation_id IN (SELECT id FROM consultations WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM consultation_messages WHERE consultation_id IN (SELECT id FROM consultations WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM answers WHERE consultation_id IN (SELECT id FROM consultations WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM agent_runs WHERE consultation_id IN (SELECT id FROM consultations WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)) OR procedure_case_id IN (SELECT id FROM procedure_cases WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM deadlines WHERE procedure_case_id IN (SELECT id FROM procedure_cases WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM application_drafts WHERE procedure_case_id IN (SELECT id FROM procedure_cases WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM employee_events WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM procedure_questions WHERE procedure_case_id IN (SELECT id FROM procedure_cases WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?))",
      "DELETE FROM procedure_cases WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM employees WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM work_rules WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM subsidy_candidates WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM grant_candidates WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM tenant_evidence_materials WHERE tenant_id=?",
      "DELETE FROM consultations WHERE client_id IN (SELECT id FROM clients WHERE tenant_id=?)",
      "DELETE FROM upload_records WHERE tenant_id=?",
      "DELETE FROM organization_memberships WHERE organization_id IN (SELECT id FROM organizations WHERE tenant_id=?)",
      "DELETE FROM organization_view_grants WHERE organization_id IN (SELECT id FROM organizations WHERE tenant_id=?)",
      "DELETE FROM organizations WHERE tenant_id=?",
      "DELETE FROM tenant_settings WHERE tenant_id=?",
      "DELETE FROM users WHERE tenant_id=?",
      "DELETE FROM roles WHERE tenant_id=?",
      "DELETE FROM clients WHERE tenant_id=?",
      "DELETE FROM tenants WHERE id=?",
    ];
    await this.db.batch(
      statements.map((sql) => {
        const values =
          sql.includes("OR client_id IN") || (sql.includes("consultation_id IN") && sql.includes("OR procedure_case_id")) ? [tenantId, tenantId] : [tenantId];
        return this.db.prepare(sql).bind(...values);
      }),
    );
  }
}
