import { createHash, webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { expect } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

export type SqliteDatabase = {
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
};
type D1LikeDatabase = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
const createD1Database = (database: SqliteDatabase): D1LikeDatabase => {
  const prepare = (sql: string) => {
    let values: unknown[] = [];
    const statement = {
      bind(...boundValues: unknown[]) {
        values = boundValues;
        return statement;
      },
      async first<T>() {
        return (database.prepare(sql).get(...values) as T | undefined) ?? null;
      },
      async all<T>() {
        return { results: database.prepare(sql).all(...values) as T[] };
      },
      async run() {
        const result = database.prepare(sql).run(...values) as { changes: number };
        return { success: true, meta: { changes: result.changes } };
      },
    };
    return statement;
  };
  return {
    prepare,
    async batch(statements) {
      for (const statement of statements) await statement.run();
      return [];
    },
  };
};
export const env = (db: D1LikeDatabase) =>
  ({
    DB: db,
    TENANT_AUTH_ENABLED: "true",
    SSO_SECRET_KEY: btoa("0123456789abcdef".repeat(2)),
    PRODUCT_NAME: "Matrix product",
    PRICE_MONTHLY_TAX_INCLUDED_YEN: "1100",
    PRICE_MONTHLY_TAX_EXCLUDED_YEN: "1000",
    AI_ANSWER_MONTHLY_LIMIT: "100",
    USER_LIMIT: "unlimited",
  }) as never;
export const request = (db: D1LikeDatabase, cookie: string, path: string, method: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env(db),
  );

export const deserializeFixture = (image: Uint8Array) => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  return { database, db: createD1Database(database) };
};

let fixtureImage: Uint8Array | undefined;
let fixtureSnapshot: unknown;
let fixtureBuild: Promise<void> | undefined;
let resolveFixtureBuild: (() => void) | undefined;

export const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  if (!fixtureImage && fixtureBuild) await fixtureBuild;
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const database = new DatabaseSync(":memory:");
  if (fixtureImage) {
    database.deserialize(fixtureImage);
    return { database, db: createD1Database(database), baseline: fixtureSnapshot };
  }
  fixtureBuild = new Promise<void>((resolve) => {
    resolveFixtureBuild = resolve;
  });
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database
    .prepare("INSERT INTO tenants(id,name,created_at,contract_ended_at) VALUES (?,?,?,?),(?,?,?,?)")
    .run("tenant-a", "Tenant A", now, null, "tenant-b", "Tenant B", now, null);
  const users = [
    ["owner-a", "tenant-a", "owner@example.com", "Owner"],
    ["staff-a", "tenant-a", "staff@example.com", null],
    ["staff-b", "tenant-b", "other@example.com", null],
    ["view-a", "tenant-a", "view@example.com", null],
    ["none-a", "tenant-a", "none@example.com", null],
    ["target-view", "tenant-a", "target-view@example.com", null],
    ["target-hidden", "tenant-a", "target-hidden@example.com", null],
    ["owner-b", "tenant-b", "owner-b@example.com", "Owner"],
    ["superadmin", null, "superadmin@example.com", "SuperAdmin"],
  ];
  for (const [id, tenantId, email, role] of users)
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run(id, tenantId, email, role === "SuperAdmin" ? "" : passwordHash, role, now);
  database
    .prepare(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)",
    )
    .run(
      "client-a",
      "Client A",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-hidden",
      "Client hidden",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-b",
      "Client B",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-b",
    );
  database
    .prepare(
      "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?)",
    )
    .run(
      "department-a",
      "tenant-a",
      "department",
      "Department A",
      null,
      now,
      now,
      "department-hidden",
      "tenant-a",
      "department",
      "Department hidden",
      null,
      now,
      now,
      "client-org-a",
      "tenant-a",
      "client",
      null,
      "client-a",
      now,
      now,
      "client-org-hidden",
      "tenant-a",
      "client",
      null,
      "client-hidden",
      now,
      now,
    );
  database
    .prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?),(?,?)")
    .run("target-view", "client-org-a", "target-hidden", "department-hidden", "view-a", "client-org-a");
  database
    .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)")
    .run(
      "consultation-tenant-a",
      "client-a",
      "Question",
      "needs_review",
      now,
      now,
      "answer",
      "[]",
      "consultation-hidden",
      "client-hidden",
      "Hidden",
      "needs_review",
      now,
      now,
      "answer",
      "[]",
    );
  database
    .prepare("INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)")
    .run("answer-tenant-a", "consultation-tenant-a", "Answer", 0.9, "answer", null, now);
  database
    .prepare("INSERT INTO employees(id,client_id,display_name,hired_on,employment_type) VALUES (?,?,?,?,?)")
    .run("employee-tenant-a", "client-a", "Employee A", "2026-12-01", "full_time");
  database
    .prepare("INSERT INTO evidence(id,kind,title,source_url,source_version,fetched_at,body) VALUES (?,?,?,?,?,?,?)")
    .run("evidence-tenant-a", "law", "Evidence A", "https://example.com/evidence-a", "v1", now, "Evidence body");
  database
    .prepare(
      "INSERT INTO agent_runs(id,consultation_id,procedure_case_id,task,model,input_hash,evidence_ids_json,confidence,decision,created_at) VALUES (?,?,?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?,?,?)",
    )
    .run(
      "agent-run-tenant-a",
      "consultation-tenant-a",
      null,
      "answer",
      "model",
      "hash-a",
      "[]",
      0.9,
      "answer",
      now,
      "agent-run-hidden",
      "consultation-hidden",
      null,
      "answer",
      "model",
      "hash-hidden",
      "[]",
      0.9,
      "answer",
      now,
    );
  database.prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)").run("client-a", "v3", "target-view", now);
  database
    .prepare("INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?)")
    .run(
      "procedure-tenant-a",
      "client-a",
      "employee-tenant-a",
      "join",
      "drafted",
      "2026-12-01",
      now,
      "procedure-hidden",
      "client-hidden",
      null,
      "join",
      "drafted",
      "2026-12-01",
      now,
    );
  database
    .prepare("INSERT INTO deadlines(id,procedure_case_id,due_on,basis_evidence_id,status) VALUES (?,?,?,?,?)")
    .run("deadline-tenant-a", "procedure-tenant-a", "2027-01-15", null, "open");
  database
    .prepare("INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)")
    .run("draft-tenant-a", "procedure-tenant-a", "shaho-acquisition-v1", "{}", '{"errors":[]}', "drafted");
  database.prepare("INSERT INTO grant_courses(id,course_name,source_url) VALUES (?,?,?)").run("course-1", "Course 1", "https://example.com/course-1");
  database
    .prepare(
      "INSERT INTO grant_candidates(id,client_id,course_id,confirmed_requirement_count,unconfirmed_requirement_count,basis_json,created_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?)",
    )
    .run("candidate-tenant-a", "client-a", "course-1", 1, 0, "{}", now, "candidate-hidden", "client-hidden", "course-1", 1, 0, "{}", now);
  const operations = [
    "consultation-view",
    "answer-draft-edit",
    "answer-approve-reply",
    "procedure-draft-edit",
    "procedure-approve",
    "client-and-employee-register",
    "evidence-register",
    "subsidy-candidate-view-update",
    "ai-usage-record-view",
    "user-manage",
    "organization-manage",
    "role-manage",
    "data-upload",
  ];
  for (const operation of operations)
    for (const visibility of ["tenant", "viewable-organizations"]) {
      const roleId = `${operation}-${visibility}`;
      database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run(roleId, "tenant-a", roleId, now);
      database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run(roleId, operation, visibility);
    }
  for (const operation of operations)
    for (const visibility of ["tenant", "viewable-organizations"]) {
      const id = `${operation}-${visibility === "tenant" ? "t" : "v"}`;
      database
        .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
        .run(id, "tenant-a", `${id}@example.com`, passwordHash, null, now);
      database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run(id, `${operation}-${visibility}`);
      if (visibility === "viewable-organizations") {
        database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?),(?,?)").run(id, "department-a", id, "client-org-a");
        database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run(id, "department-a");
      }
    }
  database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("user-manage-v", "client-a");
  database
    .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?),(?,?,?,?)")
    .run("role-edit", "tenant-a", "Role edit", now, "role-delete", "tenant-a", "Role delete", now);
  const principals = ["SuperAdmin", "Owner A", "Owner B", "No role", ...operations.flatMap((operation) => [`${operation} T`, `${operation} V`])];
  const userId = (principal: string) =>
    principal === "SuperAdmin"
      ? "superadmin"
      : principal === "Owner A"
        ? "owner-a"
        : principal === "Owner B"
          ? "owner-b"
          : principal === "No role"
            ? "none-a"
            : `${principal.split(" ")[0]}-${principal.endsWith(" T") ? "t" : "v"}`;
  for (const principal of principals) {
    const token = `matrix-${principal}`;
    database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run(createHash("sha256").update(token).digest("hex"), userId(principal), now, new Date(Date.now() + 86_400_000).toISOString());
  }
  fixtureImage = database.serialize();
  fixtureSnapshot = snapshot(database);
  resolveFixtureBuild?.();
  return { database, db: createD1Database(database), baseline: fixtureSnapshot };
};
export const snapshot = (database: SqliteDatabase) => {
  const tables = database.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").all() as Array<{
    name: string;
  }>;
  const immutableTables = new Set(["work_rules", "role_scopes_backup", "users_new", "user_sessions_backup"]);
  return tables.filter(({ name }) => !immutableTables.has(name)).map(({ name }) => [name, database.prepare(`SELECT * FROM "${name}"`).all()]);
};

export type MatrixOperation =
  | "consultation-view"
  | "answer-draft-edit"
  | "answer-approve-reply"
  | "procedure-draft-edit"
  | "procedure-approve"
  | "client-and-employee-register"
  | "evidence-register"
  | "subsidy-candidate-view-update"
  | "ai-usage-record-view"
  | "user-manage"
  | "organization-manage"
  | "role-manage"
  | "data-upload";
export type MatrixPrincipal = "SuperAdmin" | "Owner A" | "Owner B" | "No role" | `${MatrixOperation} T` | `${MatrixOperation} V`;
export type MatrixRow = {
  route: `${string} ${string}`;
  method: string;
  path: string;
  body?: unknown;
  success: number;
  allow: Partial<Record<MatrixOperation, ("T" | "V")[]>>;
  owner: boolean;
  superAdmin: boolean;
  anyLoggedInPrincipal?: true;
  tenantUsersOnly?: true;
  outOfRange?: { path: string; body?: unknown };
  listIds?: { key: "consultations" | "procedures" | "candidates" | "users" | "organizations" | "aiUsageRecords"; ids: string[] };
  me?: boolean;
  allTenantUsers?: boolean;
};
const matrixB = (operation: MatrixOperation) => ({ [operation]: ["T", "V"] as ("T" | "V")[] });
const matrixT = (operation: MatrixOperation) => ({ [operation]: ["T"] as ("T" | "V")[] });
export const matrixOperations: MatrixOperation[] = [
  "consultation-view",
  "answer-draft-edit",
  "answer-approve-reply",
  "procedure-draft-edit",
  "procedure-approve",
  "client-and-employee-register",
  "evidence-register",
  "subsidy-candidate-view-update",
  "ai-usage-record-view",
  "user-manage",
  "organization-manage",
  "role-manage",
  "data-upload",
];
export const matrixRows: MatrixRow[] = [
  {
    route: "GET /api/me",
    method: "GET",
    path: "/api/me",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: true,
    me: true,
    allTenantUsers: true,
  },
  {
    route: "GET /api/agent-runs",
    method: "GET",
    path: "/api/agent-runs",
    success: 200,
    allow: matrixB("ai-usage-record-view"),
    owner: true,
    superAdmin: false,
    listIds: undefined,
  },
  {
    route: "GET /api/agent-runs/:id",
    method: "GET",
    path: "/api/agent-runs/agent-run-tenant-a",
    success: 200,
    allow: matrixB("ai-usage-record-view"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/agent-runs/agent-run-hidden" },
  },
  {
    route: "GET /api/ai-usage-records",
    method: "GET",
    path: "/api/ai-usage-records",
    success: 200,
    allow: matrixB("ai-usage-record-view"),
    owner: true,
    superAdmin: false,
    listIds: { key: "aiUsageRecords", ids: ["agent-run-tenant-a"] },
  },
  {
    route: "POST /api/evidence-materials",
    method: "POST",
    path: "/api/evidence-materials",
    body: { clientId: "client-a", title: "Evidence", body: "Evidence body", sourceUrl: "https://example.com/evidence", sourceVersion: "v1" },
    success: 201,
    allow: matrixB("evidence-register"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "PUT /api/procedures/:id/draft",
    method: "PUT",
    path: "/api/procedures/procedure-tenant-a/draft",
    body: {
      displayName: "Employee A",
      address: "Address",
      employmentType: "full_time",
      hiredOn: "2026-12-01",
      monthlyPayYen: 300000,
      applicableInsurance: "健康保険・厚生年金",
      prefecture: "千葉県",
      ageYears: 35,
    },
    success: 200,
    allow: matrixB("procedure-draft-edit"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "GET /api/clients",
    method: "GET",
    path: "/api/clients",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    allTenantUsers: true,
  },
  {
    route: "POST /api/clients",
    method: "POST",
    path: "/api/clients",
    body: { name: "Created client", prefecture: "p", municipality: "m", industry: "i", employeeBand: "e" },
    success: 201,
    allow: matrixT("client-and-employee-register"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "GET /api/clients/:id",
    method: "GET",
    path: "/api/clients/client-a",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/clients/client-hidden" },
  },
  {
    route: "PUT /api/clients/:id",
    method: "PUT",
    path: "/api/clients/client-a",
    body: { name: "Updated client", prefecture: "p", municipality: "m", industry: "i", employeeBand: "e" },
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/clients/client-hidden", body: { name: "Updated hidden", prefecture: "p", municipality: "m", industry: "i", employeeBand: "e" } },
  },
  {
    route: "GET /api/clients/:id/work-rules",
    method: "GET",
    path: "/api/clients/client-a/work-rules",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/clients/client-hidden/work-rules" },
  },
  {
    route: "PUT /api/consultations/:id/answer",
    method: "PUT",
    path: "/api/consultations/consultation-tenant-a/answer",
    body: { body: "Edited answer" },
    success: 200,
    allow: matrixB("answer-draft-edit"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations/consultation-hidden/answer", body: { body: "Edited hidden answer" } },
  },
  {
    route: "POST /api/procedures/:id/answer",
    method: "POST",
    path: "/api/procedures/procedure-tenant-a/answer",
    body: { answers: { address: "answer" } },
    success: 200,
    allow: { ...matrixB("procedure-draft-edit"), ...matrixB("procedure-approve") },
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/procedures/procedure-hidden/answer", body: { answers: { address: "answer" } } },
  },
  {
    route: "GET /api/employees",
    method: "GET",
    path: "/api/employees",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/employees?clientId=client-hidden" },
  },
  { route: "GET /api/evidence", method: "GET", path: "/api/evidence", success: 200, allow: {}, owner: true, superAdmin: false, allTenantUsers: true },
  {
    route: "GET /api/evidence/:id",
    method: "GET",
    path: "/api/evidence/evidence-tenant-a",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
    allTenantUsers: true,
  },
  {
    route: "GET /api/grant-courses",
    method: "GET",
    path: "/api/grant-courses",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
    allTenantUsers: true,
  },
  {
    route: "POST /api/consultations",
    method: "POST",
    path: "/api/consultations",
    body: { clientId: "client-a", subject: "subject", body: "body" },
    success: 200,
    allow: matrixB("answer-draft-edit"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations", body: { clientId: "client-hidden", subject: "subject", body: "body" } },
  },
  {
    route: "GET /api/consultations",
    method: "GET",
    path: "/api/consultations",
    success: 200,
    allow: matrixB("consultation-view"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations?clientId=client-hidden" },
    listIds: { key: "consultations", ids: ["consultation-tenant-a"] },
  },
  {
    route: "GET /api/consultations/:id",
    method: "GET",
    path: "/api/consultations/consultation-tenant-a?clientId=client-a",
    success: 200,
    allow: matrixB("consultation-view"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations/consultation-hidden?clientId=client-hidden" },
  },
  {
    route: "GET /api/auth/me",
    method: "GET",
    path: "/api/auth/me",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: true,
    anyLoggedInPrincipal: true,
  },
  {
    route: "POST /api/consultations/:id/approve",
    method: "POST",
    path: "/api/consultations/consultation-tenant-a/approve?clientId=client-a",
    body: {},
    success: 200,
    allow: matrixB("answer-approve-reply"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations/consultation-hidden/approve?clientId=client-hidden", body: {} },
  },
  {
    route: "POST /api/consultations/:id/review-request",
    method: "POST",
    path: "/api/consultations/consultation-tenant-a/review-request?clientId=client-a",
    body: {},
    success: 200,
    allow: matrixB("answer-draft-edit"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consultations/consultation-hidden/review-request?clientId=client-hidden", body: {} },
  },
  {
    route: "POST /api/consents",
    method: "POST",
    path: "/api/consents",
    body: { clientId: "client-a", noticeVersion: "v3", consentedBy: "target-view" },
    success: 201,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consents", body: { clientId: "client-hidden", noticeVersion: "v3", consentedBy: "target-hidden" } },
  },
  {
    route: "GET /api/consents",
    method: "GET",
    path: "/api/consents?clientId=client-a",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/consents?clientId=client-hidden" },
  },
  {
    route: "POST /api/employee-events",
    method: "POST",
    path: "/api/employee-events",
    body: { clientId: "client-a", kind: "join", employee: { name: "Employee", hiredOn: "2026-12-01", birthDate: "1990-01-01", monthlyRemuneration: 300000 } },
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: {
      path: "/api/employee-events",
      body: {
        clientId: "client-hidden",
        kind: "join",
        employee: { name: "Employee", hiredOn: "2026-12-01", birthDate: "1990-01-01", monthlyRemuneration: 300000 },
      },
    },
  },
  {
    route: "GET /api/procedures",
    method: "GET",
    path: "/api/procedures",
    success: 200,
    allow: { ...matrixB("procedure-draft-edit"), ...matrixB("procedure-approve") },
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/procedures?clientId=client-hidden" },
    listIds: { key: "procedures", ids: ["procedure-tenant-a"] },
  },
  {
    route: "GET /api/procedures/:id",
    method: "GET",
    path: "/api/procedures/procedure-tenant-a?clientId=client-a",
    success: 200,
    allow: { ...matrixB("procedure-draft-edit"), ...matrixB("procedure-approve") },
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/procedures/procedure-hidden?clientId=client-hidden" },
  },
  {
    route: "GET /api/employees",
    method: "GET",
    path: "/api/employees",
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/employees?clientId=client-hidden" },
  },
  {
    route: "POST /api/procedures/bulk-approve",
    method: "POST",
    path: "/api/procedures/bulk-approve?clientId=client-a",
    body: { procedureCaseIds: ["procedure-tenant-a"] },
    success: 200,
    allow: matrixB("procedure-approve"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/procedures/bulk-approve?clientId=client-hidden", body: { procedureCaseIds: ["procedure-hidden"] } },
  },
  {
    route: "POST /api/grant-candidates/generate",
    method: "POST",
    path: "/api/grant-candidates/generate",
    body: { clientId: "client-a" },
    success: 200,
    allow: matrixB("subsidy-candidate-view-update"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/grant-candidates/generate", body: { clientId: "client-hidden" } },
  },
  {
    route: "GET /api/grant-candidates",
    method: "GET",
    path: "/api/grant-candidates",
    success: 200,
    allow: matrixB("subsidy-candidate-view-update"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/grant-candidates?clientId=client-hidden" },
    listIds: { key: "candidates", ids: ["candidate-tenant-a"] },
  },
  { route: "GET /api/roles", method: "GET", path: "/api/roles", success: 200, allow: matrixB("role-manage"), owner: true, superAdmin: false },
  {
    route: "POST /api/roles",
    method: "POST",
    path: "/api/roles",
    body: { name: "created", scopes: [], operations: [] },
    success: 201,
    allow: matrixT("role-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "PUT /api/roles/:id",
    method: "PUT",
    path: "/api/roles/role-edit",
    body: { name: "edited", scopes: [], operations: [] },
    success: 200,
    allow: matrixT("role-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "DELETE /api/roles/:id",
    method: "DELETE",
    path: "/api/roles/role-delete",
    success: 204,
    allow: matrixT("role-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "GET /api/users",
    method: "GET",
    path: "/api/users",
    success: 200,
    allow: { ...matrixB("user-manage"), ...matrixT("organization-manage"), ...matrixB("role-manage") },
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/users" },
    listIds: {
      key: "users",
      ids: [
        "view-a",
        "target-view",
        ...matrixOperations.filter((operation) => operation !== "user-manage").map((operation) => `${operation}-v`),
        "user-manage-v",
      ],
    },
  },
  {
    route: "POST /api/users",
    method: "POST",
    path: "/api/users",
    body: { name: "Created", email: "created@example.com", roleIds: [] },
    success: 201,
    allow: matrixT("user-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "POST /api/users/import",
    method: "POST",
    path: "/api/users/import",
    body: { csv: "name,email,role,organization\nImported,imported@example.com,,", confirm: true },
    success: 200,
    allow: matrixT("user-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "PUT /api/users/:id/organizations",
    method: "PUT",
    path: "/api/users/target-view/organizations",
    body: { organizationIds: ["department-a"] },
    success: 200,
    allow: matrixB("user-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/users/target-hidden/organizations", body: { organizationIds: ["department-hidden"] } },
  },
  {
    route: "PUT /api/users/:id/organization-views",
    method: "PUT",
    path: "/api/users/target-view/organization-views",
    body: { organizationIds: ["department-a"] },
    success: 200,
    allow: matrixB("user-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/users/target-hidden/organization-views", body: { organizationIds: ["department-hidden"] } },
  },
  {
    route: "PUT /api/users/:id/clients",
    method: "PUT",
    path: "/api/users/user-manage-v/clients",
    body: { clientIds: ["client-a"] },
    success: 200,
    allow: matrixB("user-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/users/user-manage-v/clients", body: { clientIds: ["client-hidden"] } },
  },
  {
    route: "PUT /api/users/:id/roles",
    method: "PUT",
    path: "/api/users/target-view/roles",
    body: { roleIds: [] },
    success: 200,
    allow: matrixB("role-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/users/target-hidden/roles", body: { roleIds: [] } },
  },
  {
    route: "GET /api/organizations",
    method: "GET",
    path: "/api/organizations",
    success: 200,
    allow: matrixB("organization-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/organizations" },
    listIds: { key: "organizations", ids: ["department-a", "client-org-a"] },
  },
  {
    route: "GET /api/organizations/:id",
    method: "GET",
    path: "/api/organizations/department-a",
    success: 200,
    allow: matrixB("organization-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/organizations/department-hidden" },
  },
  {
    route: "PUT /api/organizations/:id",
    method: "PUT",
    path: "/api/organizations/department-a",
    body: { name: "Renamed" },
    success: 200,
    allow: matrixB("organization-manage"),
    owner: true,
    superAdmin: false,
    outOfRange: { path: "/api/organizations/department-hidden", body: { name: "Hidden renamed" } },
  },
  {
    route: "POST /api/organizations",
    method: "POST",
    path: "/api/organizations",
    body: { kind: "department", name: "Created department" },
    success: 201,
    allow: matrixT("organization-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "POST /api/organizations/import",
    method: "POST",
    path: "/api/organizations/import",
    body: { csv: "kind,name\ndepartment,Imported", confirm: true },
    success: 200,
    allow: matrixT("organization-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "POST /api/clients/import",
    method: "POST",
    path: "/api/clients/import",
    body: { csv: "name,prefecture,municipality,industry,employee_band\nImported,p,m,i,e", confirm: true },
    success: 200,
    allow: matrixB("client-and-employee-register"),
    owner: true,
    superAdmin: false,
  },
  { route: "GET /api/tenant/settings", method: "GET", path: "/api/tenant/settings", success: 200, allow: {}, owner: true, superAdmin: false },
  {
    route: "PUT /api/tenant/settings",
    method: "PUT",
    path: "/api/tenant/settings",
    body: { officeName: "Tenant A", notificationEmail: null, consultationAutoAnswer: "unset" },
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
  },
  { route: "GET /api/tenant/sso-connection", method: "GET", path: "/api/tenant/sso-connection", success: 404, allow: {}, owner: true, superAdmin: false },
  {
    route: "PUT /api/tenant/sso-connection",
    method: "PUT",
    path: "/api/tenant/sso-connection",
    body: { provider: "google", clientId: "id", clientSecret: "secret", microsoftTenantId: null, allowedEmailDomain: "example.com" },
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
  },
  { route: "GET /api/tenant/data-export", method: "GET", path: "/api/tenant/data-export", success: 409, allow: {}, owner: true, superAdmin: false },
  { route: "GET /api/audit-events", method: "GET", path: "/api/audit-events", success: 200, allow: {}, owner: true, superAdmin: false },
  {
    route: "GET /api/terms/owner-consent-status",
    method: "GET",
    path: "/api/terms/owner-consent-status",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
    anyLoggedInPrincipal: true,
    tenantUsersOnly: true,
  },
  {
    route: "GET /api/application/confirmation",
    method: "GET",
    path: "/api/application/confirmation",
    success: 200,
    allow: {},
    owner: true,
    superAdmin: false,
    anyLoggedInPrincipal: true,
  },
  {
    route: "POST /api/terms/consents",
    method: "POST",
    path: "/api/terms/consents",
    body: { kind: "terms-of-service", name: "not-current" },
    success: 409,
    allow: {},
    owner: true,
    superAdmin: false,
    anyLoggedInPrincipal: true,
    tenantUsersOnly: true,
  },
  {
    route: "GET /api/users/assignable-clients",
    method: "GET",
    path: "/api/users/assignable-clients",
    success: 200,
    allow: matrixB("user-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "GET /api/organizations/client-options",
    method: "GET",
    path: "/api/organizations/client-options",
    success: 200,
    allow: matrixT("organization-manage"),
    owner: true,
    superAdmin: false,
  },
  {
    route: "PUT /api/tenants/:id/owner",
    method: "PUT",
    path: "/api/tenants/tenant-a/owner",
    body: { ownerName: "New Owner", ownerEmail: "new-owner@example.com" },
    success: 200,
    allow: {},
    owner: false,
    superAdmin: true,
  },
  { route: "GET /api/tenants", method: "GET", path: "/api/tenants", success: 200, allow: {}, owner: false, superAdmin: true },
  {
    route: "POST /api/tenants",
    method: "POST",
    path: "/api/tenants",
    body: { name: "Tenant C", ownerEmail: "owner-c@example.com" },
    success: 201,
    allow: {},
    owner: false,
    superAdmin: true,
  },
  {
    route: "POST /api/eval/judge",
    method: "POST",
    path: "/api/eval/judge",
    body: { expectedConclusion: "yes", answer: "yes" },
    success: 200,
    allow: {},
    owner: false,
    superAdmin: true,
  },
];

export const matrixPrincipals: MatrixPrincipal[] = [
  "SuperAdmin",
  "Owner A",
  "Owner B",
  "No role",
  ...matrixOperations.flatMap((operation) => [`${operation} T` as const, `${operation} V` as const]),
];
export const matrixOwnerBRoutes = new Set([
  "GET /api/me",
  "GET /api/agent-runs",
  "GET /api/ai-usage-records",
  "GET /api/clients",
  "POST /api/clients",
  "GET /api/evidence",
  "GET /api/evidence/:id",
  "GET /api/grant-courses",
  "GET /api/consultations",
  "GET /api/procedures",
  "GET /api/employees",
  "GET /api/grant-candidates",
  "GET /api/roles",
  "DELETE /api/roles/:id",
  "POST /api/roles",
  "GET /api/users",
  "GET /api/users/assignable-clients",
  "GET /api/organizations/client-options",
  "POST /api/users",
  "POST /api/users/import",
  "GET /api/organizations",
  "POST /api/organizations",
  "POST /api/organizations/import",
  "POST /api/clients/import",
  "GET /api/tenant/settings",
  "PUT /api/tenant/settings",
  "GET /api/tenant/sso-connection",
  "PUT /api/tenant/sso-connection",
  "GET /api/tenant/data-export",
  "GET /api/audit-events",
]);
export const matrixPublicRoutes = new Set([
  "GET /health",
  "GET /api/notice",
  "POST /api/auth/login",
  "POST /api/auth/logout",
  "GET /api/auth/sso/start",
  "GET /api/auth/sso/callback",
  "GET /api/terms/current",
]);
export type MatrixPrincipalGroup = { row: MatrixRow; name: string; principals: MatrixPrincipal[] };
export const matrixPrincipalGroups: MatrixPrincipalGroup[] = matrixRows.flatMap((row) =>
  matrixPrincipals.map((principal) => ({ row, name: principal, principals: [principal] })),
);
export const matrixFixture = await seed();
export const matrixFixtureImage = matrixFixture.database.serialize();
const matrixFixtureImageBuffer = Buffer.from(matrixFixtureImage);
const matrixCaseFixture = deserializeFixture(matrixFixtureImage);

const matrixExpected = (row: MatrixRow, principal: MatrixPrincipal, outOfRange: boolean) => {
  if (row.tenantUsersOnly && principal === "SuperAdmin") return 401;
  if (row.anyLoggedInPrincipal) return row.success;
  if (principal === "SuperAdmin") return row.superAdmin ? row.success : 403;
  if (row.me) return row.success;
  if (principal === "Owner A") return row.owner ? row.success : 403;
  if (principal === "Owner B") return matrixOwnerBRoutes.has(row.route) ? row.success : 403;
  if (principal === "No role") return row.me || row.allTenantUsers ? row.success : 403;
  if (row.allTenantUsers) return row.success;
  const [operation, visibility] = principal.split(/ (?=[TV]$)/) as [MatrixOperation, "T" | "V"];
  return row.allow[operation]?.includes(visibility) && !(outOfRange && visibility === "V") ? row.success : 403;
};
const matrixResponseIds = async (response: Response, key: NonNullable<MatrixRow["listIds"]>["key"]) =>
  ((await response.json()) as Record<string, Array<{ id: string }>>)[key].map((item) => item.id);
const matrixTotalChanges = (database: Parameters<typeof snapshot>[0]) =>
  (database.prepare("SELECT total_changes() AS total_changes").get() as { total_changes: number }).total_changes;
const matrixStatusOptions = (row: MatrixRow, wanted: number) =>
  wanted === 403 &&
  [
    "GET /api/consultations/:id",
    "GET /api/procedures/:id",
    "GET /api/organizations/:id",
    "PUT /api/organizations/:id",
    "PUT /api/users/:id/organizations",
    "PUT /api/users/:id/organization-views",
    "PUT /api/users/:id/clients",
    "PUT /api/users/:id/roles",
  ].includes(row.route)
    ? [403, 404]
    : [wanted];
const matrixOwnerBCrossTenantRoutes = new Set([
  "PUT /api/roles/:id",
  "PUT /api/users/:id/organizations",
  "PUT /api/users/:id/organization-views",
  "PUT /api/users/:id/clients",
]);
const matrixIsOutOfRange = (row: MatrixRow, principal: MatrixPrincipal) =>
  !principal.endsWith(" V") || !row.outOfRange ? false : row.outOfRange.path !== row.path || JSON.stringify(row.outOfRange.body) !== JSON.stringify(row.body);

export const runMatrixPrincipalCase = async (row: MatrixRow, principal: MatrixPrincipal) => {
  const caseFixture = matrixCaseFixture;
  const outOfRange = matrixIsOutOfRange(row, principal);
  const path = outOfRange ? row.outOfRange?.path : row.path;
  const body = outOfRange ? row.outOfRange?.body : row.body;
  const wanted = matrixExpected(row, principal, outOfRange);
  const beforeChanges = matrixTotalChanges(caseFixture.database);
  try {
    const crossTenantRoleDelete = principal === "Owner B" && row.route === "DELETE /api/roles/:id";
    const beforeSnapshot = crossTenantRoleDelete ? snapshot(caseFixture.database) : undefined;
    const beforeTenantAAuditEvents = crossTenantRoleDelete
      ? caseFixture.database.prepare("SELECT * FROM audit_events WHERE tenant_id = ?").all("tenant-a")
      : undefined;
    const response = await request(caseFixture.db, `__Host-session=matrix-${principal}`, path ?? row.path, row.method, body);
    const allowedStatuses = principal === "Owner B" && matrixOwnerBCrossTenantRoutes.has(row.route) ? [400, 403, 404] : matrixStatusOptions(row, wanted);
    const mismatches: Array<{ principal: MatrixPrincipal; expected: number | number[]; actual: number | string }> = [];
    if (!allowedStatuses.includes(response.status)) mismatches.push({ principal, expected: allowedStatuses, actual: response.status });
    if (response.status === row.success && row.listIds && principal.endsWith(" V") && !outOfRange) {
      const actualIds = await matrixResponseIds(response, row.listIds.key);
      if (JSON.stringify([...actualIds].sort()) !== JSON.stringify([...row.listIds.ids].sort()))
        mismatches.push({ principal, expected: row.listIds.ids.map(() => 200), actual: `ids:${actualIds.join(",")}` });
    }
    if (wanted === 403 && beforeChanges !== matrixTotalChanges(caseFixture.database))
      mismatches.push({ principal, expected: 403, actual: "state changed although denied" });
    if (beforeSnapshot && beforeTenantAAuditEvents) {
      expect(response.status).toBe(204);
      expect(snapshot(caseFixture.database).filter(([table]) => table !== "audit_events")).toEqual(
        beforeSnapshot.filter(([table]) => table !== "audit_events"),
      );
      expect(caseFixture.database.prepare("SELECT * FROM audit_events WHERE tenant_id = ?").all("tenant-a")).toEqual(beforeTenantAAuditEvents);
    }
    if (wanted === 403) expect(Buffer.compare(Buffer.from(caseFixture.database.serialize()), matrixFixtureImageBuffer)).toBe(0);
    expect(
      mismatches,
      `${row.route}: ${mismatches.map(({ principal, expected: expectedStatus, actual }) => `${principal}: ${JSON.stringify(expectedStatus)}->${actual}`).join("; ")}`,
    ).toEqual([]);
  } finally {
    if (beforeChanges !== matrixTotalChanges(caseFixture.database)) caseFixture.database.deserialize(matrixFixtureImage);
  }
};
