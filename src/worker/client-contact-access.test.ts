import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};
type Call = readonly [method: string, path: string, body?: unknown];

const now = "2026-12-27T00:00:00.000Z";

const makeD1 = (database: Sqlite) => ({
  prepare(sql: string) {
    let values: unknown[] = [];
    const statement = {
      bind(...next: unknown[]) {
        values = next;
        return statement;
      },
      async first() {
        return database.prepare(sql).get(...values) ?? null;
      },
      async run() {
        return database.prepare(sql).run(...values);
      },
      async all() {
        return { results: database.prepare(sql).all(...values) };
      },
    };
    return statement;
  },
  async batch(statements: Array<{ run(): Promise<unknown> }>) {
    for (const statement of statements) await statement.run();
    return [];
  },
});

let env: never;
const cookies: Record<string, string> = {};
const loginKinds: Record<string, string> = {};
let database: Sqlite;

const request = (actor: string, [method, path, body]: Call) =>
  app.request(
    path,
    {
      method,
      headers: { cookie: cookies[actor] ?? "", ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env,
  );

const login = async (actor: string, email: string, password: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password }) },
    env,
  );
  expect(response.status, `login ${actor}`).toBe(200);
  cookies[actor] = response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  loginKinds[actor] = ((await response.json()) as { user: { kind: string } }).user.kind;
};

const issueContact = async (issuer: string, actor: string, organizationId: string) => {
  const email = `${actor}@example.com`;
  const created = await request(issuer, ["POST", "/api/users", { name: actor, email, roleIds: [] }]);
  expect(created.status, `create ${actor}`).toBe(201);
  const { user, initialPassword } = (await created.json()) as { user: { id: string }; initialPassword: string };
  const assigned = await request(issuer, ["PUT", `/api/users/${user.id}/organizations`, { organizationIds: [organizationId] }]);
  expect(assigned.status, `assign ${actor}`).toBe(200);
  await login(actor, email, initialPassword);
};

beforeAll(async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  database = new DatabaseSync(":memory:");
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  env = { DB: makeD1(database), TENANT_AUTH_ENABLED: "true", WEB_SCREENS_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" } as never;
  const run = (sql: string, ...values: unknown[]) => database.prepare(sql).run(...values);
  const notice = (await (await app.request("/api/notice", {}, env)).json()) as { noticeVersion: string };
  for (const tenant of ["tenant-a", "tenant-b"]) run("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", tenant, tenant, now);
  for (const [id, role] of [
    ["owner-a", "Owner"],
    ["manager-a", null],
    ["staff-a", null],
    ["department-a", null],
  ])
    run(
      "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
      id,
      "tenant-a",
      `${id}@example.com`,
      passwordHash,
      role,
      now,
    );
  for (const [key, tenant] of [
    ["mine", "tenant-a"],
    ["other", "tenant-a"],
    ["foreign", "tenant-b"],
  ]) {
    const clientId = `client-${key}`;
    run(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
      clientId,
      clientId,
      "p",
      "m",
      "i",
      "e",
      now,
      tenant,
    );
    run(
      "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
      `org-${key}`,
      tenant,
      "client",
      null,
      clientId,
      now,
      now,
    );
    run("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)", clientId, notice.noticeVersion, "seed", now);
    run("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?)", `employee-${key}`, clientId, `Employee ${key}`);
    run(
      "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)",
      `consultation-${key}`,
      clientId,
      `Subject ${key}`,
      "open",
      now,
      now,
      "needs_review",
      "[]",
    );
    run(
      "INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)",
      `answer-${key}`,
      `consultation-${key}`,
      `UNAPPROVED-ANSWER-${key}`,
      0.4321,
      "needs_review",
      null,
      now,
    );
    run(
      "INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?)",
      `procedure-${key}`,
      clientId,
      `employee-${key}`,
      "social_insurance_acquisition",
      "collecting_info",
      "2026-12-01",
      now,
    );
    run(
      "INSERT INTO application_drafts(id,procedure_case_id,schema_version,payload_json,validation_json,status) VALUES (?,?,?,?,?,?)",
      `draft-${key}`,
      `procedure-${key}`,
      "v1",
      JSON.stringify({ officeNote: `OFFICE-DRAFT-${key}` }),
      "{}",
      "draft",
    );
  }
  run(
    "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
    "org-department",
    "tenant-a",
    "department",
    "Sales",
    null,
    now,
    now,
  );
  run("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)", "staff-role", "tenant-a", "Staff", now);
  for (const scope of ["consultation", "procedure", "client"]) run("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)", "staff-role", scope);
  run("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)", "staff-a", "staff-role");
  run("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)", "staff-a", "client-mine");
  run("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?)", "staff-a", "org-mine", "department-a", "org-department");

  for (const id of ["owner-a", "staff-a", "department-a", "manager-a"]) await login(id, `${id}@example.com`, "password");
  const role = await request("owner-a", [
    "POST",
    "/api/roles",
    { name: "User manager", scopes: [], operations: [{ operation: "user-manage", visibility: "tenant" }] },
  ]);
  expect(role.status).toBe(201);
  const roleId = ((await role.json()) as { role: { id: string } }).role.id;
  expect((await request("owner-a", ["PUT", "/api/users/manager-a/roles", { roleIds: [roleId] }])).status).toBe(200);
  await issueContact("owner-a", "contact", "org-mine");
  await issueContact("manager-a", "contact-by-manager", "org-other");
});

describe("client contact account", () => {
  it.each([
    ["contact", "client-mine"],
    ["contact-by-manager", "client-other"],
  ])("reports %s as a client of %s", async (actor, clientId) => {
    expect(loginKinds[actor]).toBe("client");
    const me = await request(actor, ["GET", "/api/me"]);
    expect(me.status).toBe(200);
    expect(await me.json()).toMatchObject({ role: null, kind: "client", clientId, operations: [] });
    const response = await request(actor, ["GET", "/api/employees"]);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { employees: Array<{ clientId: string }> };
    expect(body.employees.map((employee) => employee.clientId)).toEqual([clientId]);
  });

  it("allows POST /api/employee-events for the own client", async () => {
    const response = await request("contact", [
      "POST",
      "/api/employee-events",
      {
        clientId: "client-mine",
        kind: "leave",
        leaveDate: "2027-01-31",
        employee: { displayName: "Leaving employee", applicableInsurance: "健康保険・雇用保険" },
      },
    ]);
    expect(response.status, await response.clone().text()).toBe(200);
    const { procedureCaseId } = (await response.json()) as { procedureCaseId: string };
    expect(database.prepare("SELECT client_id,kind,event_date FROM procedure_cases WHERE id=?").get(procedureCaseId)).toMatchObject({
      client_id: "client-mine",
      kind: "social_insurance_loss",
      event_date: "2027-01-31",
    });
  });

  it("hides office-only data on GET /api/consultations/consultation-mine", async () => {
    const response = await request("contact", ["GET", "/api/consultations/consultation-mine"]);
    const text = await response.text();
    expect(response.status, text).toBe(200);
    for (const value of ["UNAPPROVED-ANSWER-mine", "0.4321", '"confidence"']) expect(text).not.toContain(value);
  });

  it.each(["other", "foreign"])("refuses every access to the %s client", async (key) => {
    const read = await request("contact", ["GET", `/api/consultations/consultation-${key}?clientId=client-mine`]);
    expect([403, 404]).toContain(read.status);
    const answer = await request("contact", [
      "POST",
      "/api/employee-events",
      {
        clientId: "client-mine",
        kind: "join",
        procedureCaseId: `procedure-${key}`,
        employee: { displayName: "Employee", applicableInsurance: "健康保険" },
      },
    ]);
    expect([403, 404]).toContain(answer.status);
  });

  it("hides office-only data on GET /api/procedures/procedure-mine", async () => {
    const response = await request("contact", ["GET", "/api/procedures/procedure-mine"]);
    const text = await response.text();
    expect(response.status, text).toBe(200);
    expect(text).not.toContain("OFFICE-DRAFT-mine");
  });

  it("allows answering the missing information of the own client's procedure", async () => {
    const response = await request("contact", ["POST", "/api/procedures/procedure-mine/answer", { answers: { monthlyPayYen: "250000" } }]);
    expect(response.status, await response.clone().text()).toBe(200);
  });

  it.each(["other", "foreign"])("refuses answering the %s client's procedure", async (key) => {
    const response = await request("contact", ["POST", `/api/procedures/procedure-${key}/answer`, { answers: { monthlyPayYen: "250000" } }]);
    expect([403, 404]).toContain(response.status);
  });
});
