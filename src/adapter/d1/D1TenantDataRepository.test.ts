import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1TenantDataRepository } from "./D1TenantDataRepository";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  close(): void;
};
type D1StatementLike = { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown>; runSync(): unknown };
type D1DatabaseLike = {
  prepare(sql: string): { bind(...values: unknown[]): D1StatementLike };
  batch(statements: D1StatementLike[]): Promise<unknown[]>;
};
const expectedTables = [
  "tenants",
  "users",
  "roles",
  "role_scopes",
  "user_roles",
  "user_clients",
  "organizations",
  "organization_memberships",
  "organization_view_grants",
  "tenant_settings",
  "audit_events",
  "tenant_sso_connections",
  "terms_consents",
  "clients",
  "employees",
  "employee_events",
  "consents",
  "work_rules",
  "consultations",
  "consultation_messages",
  "answers",
  "agent_runs",
  "procedure_cases",
  "procedure_questions",
  "deadlines",
  "application_drafts",
  "subsidy_candidates",
  "grant_candidates",
  "tenant_evidence_materials",
];
const tenantRowCountQueries: Record<string, { sql: string; values: (tenantId: string) => string[] }> = {
  tenants: { sql: "SELECT COUNT(*) AS count FROM tenants WHERE id=?", values: (tenantId) => [tenantId] },
  users: { sql: "SELECT COUNT(*) AS count FROM users WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  roles: { sql: "SELECT COUNT(*) AS count FROM roles WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  role_scopes: {
    sql: "SELECT COUNT(*) AS count FROM role_scopes JOIN roles ON roles.id=role_scopes.role_id WHERE roles.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  user_roles: {
    sql: "SELECT COUNT(*) AS count FROM user_roles JOIN users ON users.id=user_roles.user_id WHERE users.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  user_clients: {
    sql: "SELECT COUNT(*) AS count FROM user_clients JOIN users ON users.id=user_clients.user_id WHERE users.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  organizations: { sql: "SELECT COUNT(*) AS count FROM organizations WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  organization_memberships: {
    sql: "SELECT COUNT(*) AS count FROM organization_memberships JOIN users ON users.id=organization_memberships.user_id WHERE users.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  organization_view_grants: {
    sql: "SELECT COUNT(*) AS count FROM organization_view_grants JOIN users ON users.id=organization_view_grants.user_id WHERE users.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  tenant_settings: { sql: "SELECT COUNT(*) AS count FROM tenant_settings WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  audit_events: { sql: "SELECT COUNT(*) AS count FROM audit_events WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  tenant_sso_connections: {
    sql: "SELECT COUNT(*) AS count FROM tenant_sso_connections WHERE tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  terms_consents: { sql: "SELECT COUNT(*) AS count FROM terms_consents WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  clients: { sql: "SELECT COUNT(*) AS count FROM clients WHERE tenant_id=?", values: (tenantId) => [tenantId] },
  employees: {
    sql: "SELECT COUNT(*) AS count FROM employees JOIN clients ON clients.id=employees.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  employee_events: {
    sql: "SELECT COUNT(*) AS count FROM employee_events JOIN clients ON clients.id=employee_events.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  consents: {
    sql: "SELECT COUNT(*) AS count FROM consents JOIN clients ON clients.id=consents.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  work_rules: {
    sql: "SELECT COUNT(*) AS count FROM work_rules JOIN clients ON clients.id=work_rules.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  consultations: {
    sql: "SELECT COUNT(*) AS count FROM consultations JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  consultation_messages: {
    sql: "SELECT COUNT(*) AS count FROM consultation_messages JOIN consultations ON consultations.id=consultation_messages.consultation_id JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  answers: {
    sql: "SELECT COUNT(*) AS count FROM answers JOIN consultations ON consultations.id=answers.consultation_id JOIN clients ON clients.id=consultations.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  agent_runs: {
    sql: "SELECT COUNT(*) AS count FROM agent_runs LEFT JOIN consultations ON consultations.id=agent_runs.consultation_id LEFT JOIN procedure_cases ON procedure_cases.id=agent_runs.procedure_case_id LEFT JOIN clients consultation_clients ON consultation_clients.id=consultations.client_id LEFT JOIN clients procedure_clients ON procedure_clients.id=procedure_cases.client_id WHERE consultation_clients.tenant_id=? OR procedure_clients.tenant_id=?",
    values: (tenantId) => [tenantId, tenantId],
  },
  procedure_cases: {
    sql: "SELECT COUNT(*) AS count FROM procedure_cases JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  procedure_questions: {
    sql: "SELECT COUNT(*) AS count FROM procedure_questions JOIN procedure_cases ON procedure_cases.id=procedure_questions.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  deadlines: {
    sql: "SELECT COUNT(*) AS count FROM deadlines JOIN procedure_cases ON procedure_cases.id=deadlines.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  application_drafts: {
    sql: "SELECT COUNT(*) AS count FROM application_drafts JOIN procedure_cases ON procedure_cases.id=application_drafts.procedure_case_id JOIN clients ON clients.id=procedure_cases.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  subsidy_candidates: {
    sql: "SELECT COUNT(*) AS count FROM subsidy_candidates JOIN clients ON clients.id=subsidy_candidates.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  grant_candidates: {
    sql: "SELECT COUNT(*) AS count FROM grant_candidates JOIN clients ON clients.id=grant_candidates.client_id WHERE clients.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  tenant_evidence_materials: {
    sql: "SELECT COUNT(*) AS count FROM tenant_evidence_materials WHERE tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  user_sessions: {
    sql: "SELECT COUNT(*) AS count FROM user_sessions JOIN users ON users.id=user_sessions.user_id WHERE users.tenant_id=?",
    values: (tenantId) => [tenantId],
  },
  tenant_sso_login_attempts: {
    sql: "SELECT COUNT(*) AS count FROM tenant_sso_login_attempts WHERE tenant_id=?",
    values: (tenantId) => [tenantId],
  },
};
const createD1Database = (database: SqliteDatabase): D1DatabaseLike => ({
  prepare(sql) {
    let values: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async first<T>() {
        return (database.prepare(sql).get(...values) as T | undefined) ?? null;
      },
      async all<T>() {
        return { results: database.prepare(sql).all(...values) as T[] };
      },
      async run() {
        return statement.runSync();
      },
      runSync() {
        database.prepare(sql).run(...values);
        return { success: true };
      },
    };
    return statement;
  },
  batch(statements) {
    database.exec("BEGIN");
    try {
      const results = statements.map((statement) => statement.runSync());
      database.exec("COMMIT");
      return Promise.resolve(results);
    } catch (error) {
      database.exec("ROLLBACK");
      return Promise.reject(error);
    }
  },
});
const migrated = () => {
  const database = new (createRequire(import.meta.url)("node:sqlite").DatabaseSync as new (path: string) => SqliteDatabase)(":memory:");
  database.deserialize(migratedDatabaseImage());
  database.exec(`
    INSERT INTO tenants(id,name,created_at) VALUES ('tenant-a','Tenant A','2026-01-01T00:00:00.000Z'),('tenant-b','Tenant B','2026-01-01T00:00:00.000Z');
    INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES ('user-a','tenant-a','a@example.test','hash-a','Owner','2026-01-01T00:00:00.000Z'),('user-b','tenant-b','b@example.test','hash-b','Owner','2026-01-01T00:00:00.000Z');
    INSERT INTO terms_versions(id,kind,name,effective_at,body) VALUES ('terms-version-a','terms-of-service','Tenant A Terms','2026-01-01T00:00:00.000Z','Terms A'),('terms-version-b','privacy-policy','Tenant B Terms','2026-01-01T00:00:00.000Z','Terms B');
    INSERT INTO terms_consents(id,tenant_id,user_id,terms_version_id,consented_at) VALUES ('terms-consent-a','tenant-a','user-a','terms-version-a','2026-01-01T00:00:00.000Z'),('terms-consent-b','tenant-b','user-b','terms-version-b','2026-01-01T00:00:00.000Z');
    INSERT INTO roles(id,tenant_id,name,created_at) VALUES ('role-a','tenant-a','Role A','2026-01-01T00:00:00.000Z'),('role-b','tenant-b','Role B','2026-01-01T00:00:00.000Z');
    INSERT INTO role_scopes(role_id,scope) VALUES ('role-a','client'),('role-b','client');
    INSERT INTO user_roles(user_id,role_id) VALUES ('user-a','role-a'),('user-b','role-b');
    INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES ('client-a','Client A','p','m','i','e','2026-01-01T00:00:00.000Z','tenant-a'),('client-b','Client B','p','m','i','e','2026-01-01T00:00:00.000Z','tenant-b');
    INSERT INTO user_clients(user_id,client_id) VALUES ('user-a','client-a'),('user-b','client-b');
    INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES ('org-dept-a','tenant-a','department','Dept A',NULL,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),('org-client-a','tenant-a','client',NULL,'client-a','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),('org-dept-b','tenant-b','department','Dept B',NULL,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),('org-client-b','tenant-b','client',NULL,'client-b','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
    INSERT INTO organization_memberships(user_id,organization_id) VALUES ('user-a','org-client-a'),('user-b','org-client-b');
    INSERT INTO organization_view_grants(user_id,organization_id) VALUES ('user-a','org-dept-a'),('user-b','org-dept-b');
    INSERT INTO tenant_settings(tenant_id,notification_email,consultation_auto_answer) VALUES ('tenant-a','a@example.test','unset'),('tenant-b',NULL,'unset');
    INSERT INTO employees(id,client_id,display_name) VALUES ('employee-a','client-a','Employee A'),('employee-b','client-b','Employee B');
    INSERT INTO employee_events(id,client_id,employee_id,kind,payload_json,created_at) VALUES ('employee-event-a','client-a','employee-a','hired','{}','2026-01-01T00:00:00.000Z'),('employee-event-b','client-b','employee-b','hired','{}','2026-01-01T00:00:00.000Z');
    INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at) VALUES ('consultation-a','client-a','A','open','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z'),('consultation-b','client-b','B','open','2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z');
    INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES ('message-a','consultation-a','user','A','2026-01-01T00:00:00.000Z'),('message-b','consultation-b','user','B','2026-01-01T00:00:00.000Z');
    INSERT INTO answers(id,consultation_id,body,confidence,disposition,created_at) VALUES ('answer-a','consultation-a','A',1,'answer','2026-01-01T00:00:00.000Z'),('answer-b','consultation-b','B',1,'answer','2026-01-01T00:00:00.000Z');
    INSERT INTO work_rules(id,client_id,version,effective_on,source_name,extracted_text) VALUES ('rule-a','client-a','1','2026-01-01','source','A'),('rule-b','client-b','1','2026-01-01','source','B');
    INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES ('question-case-a','client-a','social_insurance_acquisition','collecting_info','2026-01-01T00:00:00.000Z'),('question-case-b','client-b','social_insurance_acquisition','collecting_info','2026-01-01T00:00:00.000Z');
    INSERT INTO procedure_questions(id,procedure_case_id,field_key,question,created_at) VALUES ('question-a','question-case-a','address','A','2026-01-01T00:00:00.000Z'),('question-b','question-case-b','address','B','2026-01-01T00:00:00.000Z');
    INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,created_at) VALUES ('case-a','client-a','employee-a','hire','open','2026-01-01T00:00:00.000Z'),('case-b','client-b','employee-b','hire','open','2026-01-01T00:00:00.000Z');
    INSERT INTO deadlines(id,procedure_case_id,due_on,status) VALUES ('deadline-a','case-a','2026-02-01','open'),('deadline-b','case-b','2026-02-01','open');
    INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES ('draft-a','case-a','1','{}','{}','drafted'),('draft-b','case-b','1','{}','{}','drafted');
    INSERT INTO subsidy_candidates(id,client_id,program_name,status,missing_conditions_json) VALUES ('subsidy-a','client-a','Program','candidate','[]'),('subsidy-b','client-b','Program','candidate','[]');
    INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES ('grant-a','client-a','employment_adjustment',1,0,'{}','2026-01-01T00:00:00.000Z'),('grant-b','client-b','employment_adjustment',1,0,'{}','2026-01-01T00:00:00.000Z');
    INSERT INTO tenant_evidence_materials(id,tenant_id,client_id,title,body,locator,source_url,source_version,registered_by,registered_at) VALUES ('evidence-a','tenant-a','client-a','Rules','A','Article 1','https://example.test/rules','2026-01-01','user-a','2026-01-01T00:00:00.000Z'),('evidence-b','tenant-b',NULL,'Rules','B',NULL,'https://example.test/rules','2026-01-01','user-b','2026-01-01T00:00:00.000Z');
    INSERT INTO agent_runs(id,consultation_id,procedure_case_id,task,model,input_hash,evidence_ids_json,decision,created_at) VALUES ('run-a','consultation-a','case-a','task','model','hash','[]','done','2026-01-01T00:00:00.000Z'),('run-b','consultation-b','case-b','task','model','hash','[]','done','2026-01-01T00:00:00.000Z');
    INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES ('client-a','1','user-a','2026-01-01T00:00:00.000Z'),('client-b','1','user-b','2026-01-01T00:00:00.000Z');
    INSERT INTO audit_events(id,tenant_id,actor_user_id,action,target_path,status,occurred_at) VALUES ('audit-a','tenant-a','user-a','test','/test',200,'2026-01-01T00:00:00.000Z'),('audit-b','tenant-b','user-b','test','/test',200,'2026-01-01T00:00:00.000Z');
    INSERT INTO tenant_sso_connections(tenant_id,provider,client_id,client_secret_ciphertext,allowed_email_domain,updated_at) VALUES ('tenant-a','google','client','secret','example.test','2026-01-01T00:00:00.000Z'),('tenant-b','google','client','secret','example.test','2026-01-01T00:00:00.000Z');
    INSERT INTO tenant_sso_login_attempts(state_digest,tenant_id,nonce,code_verifier,created_at,expires_at) VALUES ('state-a','tenant-a','nonce','verifier','2026-01-01T00:00:00.000Z','2026-01-02T00:00:00.000Z'),('state-b','tenant-b','nonce','verifier','2026-01-01T00:00:00.000Z','2026-01-02T00:00:00.000Z');
    INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES ('session-a','user-a','2026-01-01T00:00:00.000Z','2027-01-01T00:00:00.000Z'),('session-b','user-b','2026-01-01T00:00:00.000Z','2027-01-01T00:00:00.000Z');
  `);
  return { database, db: createD1Database(database) };
};

describe("D1TenantDataRepository", () => {
  it("exports every tenant-scoped table without secrets or session tables", async () => {
    const { database, db } = migrated();
    const data = await new D1TenantDataRepository(db as never).exportTenantData("tenant-a", "2026-04-01T00:00:00.000Z");
    expect(Object.keys(data.tables).sort()).toEqual([...expectedTables].sort());
    expect(data.tenant).toEqual({ id: "tenant-a", name: "Tenant A", createdAt: "2026-01-01T00:00:00.000Z", contractEndedAt: null });
    expect(JSON.stringify(data.tables)).not.toContain("password_hash");
    expect(JSON.stringify(data.tables)).not.toContain("client_secret_ciphertext");
    expect(data.tables.users).toEqual([
      { id: "user-a", tenant_id: "tenant-a", email: "a@example.test", role: "Owner", created_at: "2026-01-01T00:00:00.000Z" },
    ]);
    expect(data.tables.clients).toEqual([expect.objectContaining({ id: "client-a", tenant_id: "tenant-a" })]);
    expect(data.tables.procedure_questions).toEqual([expect.objectContaining({ id: "question-a", procedure_case_id: "question-case-a" })]);
    database.close();
  });

  it("deletes one tenant in foreign-key-safe order and leaves the other tenant", async () => {
    const { database, db } = migrated();
    const repository = new D1TenantDataRepository(db as never);
    await expect(repository.deleteTenantData("tenant-a")).resolves.toBeUndefined();
    expect(database.prepare("SELECT id FROM tenants").all()).toEqual([{ id: "tenant-b" }]);
    await expect(repository.exportTenantData("tenant-b", "2026-04-01T00:00:00.000Z")).resolves.toEqual(
      expect.objectContaining({ tenant: expect.objectContaining({ id: "tenant-b" }) }),
    );
    for (const table of [...expectedTables, "user_sessions", "tenant_sso_login_attempts"]) {
      const countQuery = tenantRowCountQueries[table];
      expect(database.prepare(countQuery.sql).get(...countQuery.values("tenant-a"))).toEqual({ count: 0 });
      expect((database.prepare(countQuery.sql).get(...countQuery.values("tenant-b")) as { count: number }).count).toBeGreaterThan(0);
    }
    database.close();
  });

  it("deletes organizations and tenant settings so the tenant row can be removed", async () => {
    const { database, db } = migrated();
    await expect(new D1TenantDataRepository(db as never).deleteTenantData("tenant-a")).resolves.toBeUndefined();
    expect(database.prepare("SELECT id FROM tenants").all()).toEqual([{ id: "tenant-b" }]);
    for (const table of ["organizations", "organization_memberships", "organization_view_grants", "tenant_settings"]) {
      const countQuery = tenantRowCountQueries[table];
      expect(database.prepare(countQuery.sql).get(...countQuery.values("tenant-a"))).toEqual({ count: 0 });
    }
    database.close();
  });

  it("keeps every tenant row when one deletion statement fails, because the deletion runs as one batch", async () => {
    const { database, db } = migrated();
    database.exec("CREATE TRIGGER fail_user_delete BEFORE DELETE ON users BEGIN SELECT RAISE(ABORT, 'forced failure'); END;");
    const countTenantRows = () =>
      Object.fromEntries(
        [...expectedTables, "user_sessions", "tenant_sso_login_attempts"].map((table) => {
          const countQuery = tenantRowCountQueries[table];
          return [table, (database.prepare(countQuery.sql).get(...countQuery.values("tenant-a")) as { count: number }).count];
        }),
      );
    const before = countTenantRows();
    expect(before.users).toBe(1);
    expect(before.audit_events + before.terms_consents + before.user_sessions).toBeGreaterThan(0);
    await expect(new D1TenantDataRepository(db as never).deleteTenantData("tenant-a")).rejects.toThrow();
    expect(countTenantRows()).toEqual(before);
    expect(database.prepare("SELECT id FROM tenants").all()).toEqual([{ id: "tenant-a" }, { id: "tenant-b" }]);
    database.close();
  });

  it("removes deleted tenant messages from the full-text index", async () => {
    const { database, db } = migrated();
    database
      .prepare("INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES (?,?,?,?,?)")
      .run("message-a-search", "consultation-a", "user", "zeppelinsecret", "2026-01-01T00:00:00.000Z");
    database
      .prepare("INSERT INTO consultation_messages(id,consultation_id,sender_role,body,created_at) VALUES (?,?,?,?,?)")
      .run("message-b-search", "consultation-b", "user", "kangarooledger", "2026-01-01T00:00:00.000Z");
    const repository = new D1TenantDataRepository(db as never);

    expect(database.prepare("SELECT rowid FROM consultation_messages_fts WHERE consultation_messages_fts MATCH 'zeppelinsecret'").all()).toHaveLength(1);
    await repository.deleteTenantData("tenant-a");
    expect(database.prepare("SELECT rowid FROM consultation_messages_fts WHERE consultation_messages_fts MATCH 'zeppelinsecret'").all()).toHaveLength(0);
    expect(database.prepare("SELECT rowid FROM consultation_messages_fts WHERE consultation_messages_fts MATCH 'kangarooledger'").all()).toHaveLength(1);
    database.close();
  });

  it("exports the organizations, their memberships and view grants, and the tenant settings of the tenant", async () => {
    const { database, db } = migrated();
    const data = await new D1TenantDataRepository(db as never).exportTenantData("tenant-a", "2026-04-01T00:00:00.000Z");
    expect(data.tables.organizations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: "org-dept-a", tenant_id: "tenant-a", kind: "department" }),
        expect.objectContaining({ id: "org-client-a", tenant_id: "tenant-a", kind: "client", client_id: "client-a" }),
      ]),
    );
    expect(data.tables.organization_memberships).toEqual([expect.objectContaining({ user_id: "user-a", organization_id: "org-client-a" })]);
    expect(data.tables.organization_view_grants).toEqual([expect.objectContaining({ user_id: "user-a", organization_id: "org-dept-a" })]);
    expect(data.tables.tenant_settings).toEqual([expect.objectContaining({ tenant_id: "tenant-a", notification_email: "a@example.test" })]);
    database.close();
  });

  it("deletes the organizations, tenant settings and upload records of a deleted tenant that has client-linked organizations", async () => {
    const { database, db } = migrated();
    database.exec(
      "INSERT INTO upload_records(id,tenant_id,actor_user_id,kind,row_count,imported_count,created_at) VALUES ('upload-a','tenant-a','user-a','users',1,1,'2026-01-01T00:00:00.000Z')",
    );
    await expect(new D1TenantDataRepository(db as never).deleteTenantData("tenant-a")).resolves.toBeUndefined();
    expect(database.prepare("SELECT id FROM tenants").all()).toEqual([{ id: "tenant-b" }]);
    for (const table of ["organizations", "organization_memberships", "organization_view_grants", "tenant_settings"]) {
      const countQuery = tenantRowCountQueries[table];
      expect(database.prepare(countQuery.sql).get(...countQuery.values("tenant-a"))).toEqual({ count: 0 });
      expect((database.prepare(countQuery.sql).get(...countQuery.values("tenant-b")) as { count: number }).count).toBeGreaterThan(0);
    }
    expect(database.prepare("SELECT COUNT(*) AS count FROM upload_records WHERE tenant_id=?").get("tenant-a")).toEqual({ count: 0 });
    database.close();
  });
});
