import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};

const now = "2026-12-27T00:00:00.000Z";
const flagOff = "false";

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

// Actors whose role grants or scopes the flag-off walk needs. Each holder is an office user
// of tenant-a with no role other than the one named, so the grant under test is the only one.
type Actor =
  | "owner-a"
  | "admin"
  | "client-user"
  | "holder-role-viewable"
  | "holder-role-tenant"
  | "holder-client-register"
  | "holder-client-register-viewable"
  | "holder-user-and-role"
  | "holder-user-manage";

const holders: Array<{ actor: Actor; roleId: string }> = [
  { actor: "holder-role-viewable", roleId: "role-role-viewable" },
  { actor: "holder-role-tenant", roleId: "role-role-tenant" },
  { actor: "holder-client-register", roleId: "role-client-register" },
  { actor: "holder-client-register-viewable", roleId: "role-client-register-viewable" },
  { actor: "holder-user-and-role", roleId: "role-user-and-role" },
  { actor: "holder-user-manage", roleId: "role-user-manage" },
];

// Seeds one tenant with an Owner, a SuperAdmin, a client-company user bound to client-a,
// the role holders above, and two consultations with an answer (one unwritten, one human-edited).
// The app env carries WEB_SCREENS_ENABLED only when the flag argument is given.
const scenario = (webScreensEnabled: string | undefined) => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  const run = (sql: string, ...values: unknown[]) => database.prepare(sql).run(...values);
  run("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", "tenant-a", "tenant-a", now);
  run(
    "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at,name) VALUES (?,?,?,?,?,?,?)",
    "owner-a",
    "tenant-a",
    "owner-a@example.com",
    passwordHash,
    "Owner",
    now,
    "Owner A",
  );
  run(
    "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
    "admin",
    null,
    "admin@example.com",
    passwordHash,
    "SuperAdmin",
    now,
  );
  run(
    "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
    "client-user",
    "tenant-a",
    "client-user@example.com",
    passwordHash,
    null,
    now,
  );
  for (const { actor } of holders)
    run(
      "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)",
      actor,
      "tenant-a",
      `${actor}@example.com`,
      passwordHash,
      null,
      now,
    );
  for (const [id, name] of [
    ["client-a", "Client A"],
    ["client-b", "Client B"],
  ])
    run(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
      id,
      name,
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
    );
  run(
    "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
    "org-client-a",
    "tenant-a",
    "client",
    null,
    "client-a",
    now,
    now,
  );
  run("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)", "client-user", "org-client-a");
  run("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?)", "client-a", "v3", "owner-a", now);

  // Role holders: each role carries exactly the operation or scope its holder is named for.
  const roleOperations: Record<string, [string, string]> = {
    "role-role-viewable": ["role-manage", "viewable-organizations"],
    "role-role-tenant": ["role-manage", "tenant"],
    "role-client-register": ["client-and-employee-register", "tenant"],
    "role-client-register-viewable": ["client-and-employee-register", "viewable-organizations"],
    "role-user-manage": ["user-manage", "tenant"],
  };
  for (const { actor, roleId } of holders) {
    run("INSERT OR IGNORE INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)", roleId, "tenant-a", roleId, now);
    const operation = roleOperations[roleId];
    if (operation) run("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)", roleId, operation[0], operation[1]);
    if (roleId === "role-user-and-role") run("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)", roleId, "user-and-role");
    run("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)", actor, roleId);
  }
  // The viewable-organizations client-register holder is granted view of the client-a organization.
  run("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)", "holder-client-register-viewable", "org-client-a");

  for (const [consultationId, answerId, disposition, body] of [
    ["consultation-unwritten", "answer-unwritten", "answer", "確認が必要です。"],
    ["consultation-edited", "answer-edited", "human_edit", "人が書いた回答"],
  ] as const) {
    run(
      "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)",
      consultationId,
      "client-a",
      "Question",
      "needs_review",
      now,
      now,
      "answer",
      "[]",
    );
    run(
      "INSERT INTO answers(id,consultation_id,body,confidence,disposition,approved_by,created_at) VALUES (?,?,?,?,?,?,?)",
      answerId,
      consultationId,
      body,
      0.5,
      disposition,
      null,
      now,
    );
  }

  const env = {
    DB: makeD1(database),
    TENANT_AUTH_ENABLED: "true",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    ...(webScreensEnabled === undefined ? {} : { WEB_SCREENS_ENABLED: webScreensEnabled }),
  } as never;
  const login = async (actor: Actor) => {
    const response = await app.request(
      "/api/auth/login",
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: `${actor}@example.com`, password: "password" }),
      },
      env,
    );
    expect(response.status).toBe(200);
    return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  };
  const call = async (actor: Actor, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) =>
    app.request(
      path,
      {
        method,
        headers: { cookie: await login(actor), ...headers, ...(body === undefined ? {} : { "content-type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      env,
    );
  return { call, database };
};

// Each row is a response that the flag-off app must give as main gives it. Main reads were
// taken from origin/main: GET /api/users gates on user-manage (viewable-organizations) and
// its list is tenant-wide only for Owner, user-and-role, or a tenant-wide user-manage grant;
// GET /api/clients lists the caller's assigned clients only; GET /api/consultations/:id has no
// answerHumanWritten key; GET /api/organizations/:id answers an unknown id with its own 404 JSON.
const usersListRows = [
  {
    case: "a role-manage holder at viewable-organizations scope is refused",
    actor: "holder-role-viewable" as Actor,
    status: 403,
    body: { error: "forbidden" },
  },
  {
    case: "a role-manage holder at tenant-wide scope is refused",
    actor: "holder-role-tenant" as Actor,
    status: 403,
    body: { error: "forbidden" },
  },
  {
    case: "a user-manage holder at tenant-wide scope gets the tenant-wide list",
    actor: "holder-user-manage" as Actor,
    status: 200,
    body: { users: expect.arrayContaining([expect.objectContaining({ id: "owner-a" }), expect.objectContaining({ id: "client-user" })]) },
  },
  {
    case: "a user-and-role scope holder gets the tenant-wide list",
    actor: "holder-user-and-role" as Actor,
    status: 200,
    body: { users: expect.arrayContaining([expect.objectContaining({ id: "owner-a" }), expect.objectContaining({ id: "client-user" })]) },
  },
];

it.each(usersListRows)("returns the same response as main when the web screens flag is off, GET /api/users for $case", async ({ actor, status, body }) => {
  const { call } = scenario(flagOff);
  const response = await call(actor, "GET", "/api/users");
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual(body);
});

const clientListRows = [
  {
    case: "a client-and-employee-register holder at tenant-wide scope lists only assigned clients",
    actor: "holder-client-register" as Actor,
    body: { clients: [], total: 0 },
  },
  {
    case: "a client-and-employee-register holder at viewable-organizations scope lists only assigned clients",
    actor: "holder-client-register-viewable" as Actor,
    body: { clients: [], total: 0 },
  },
];

it.each(clientListRows)("returns the same response as main when the web screens flag is off, GET /api/clients for $case", async ({ actor, body }) => {
  const { call } = scenario(flagOff);
  const response = await call(actor, "GET", "/api/clients");
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual(body);
});

const consultationRows = [
  { case: "an unwritten answer", consultationId: "consultation-unwritten" },
  { case: "a human-edited answer", consultationId: "consultation-edited" },
];

it.each(consultationRows)(
  "returns the same response as main when the web screens flag is off, GET /api/consultations/:id for $case, without answerHumanWritten",
  async ({ consultationId }) => {
    const { call } = scenario(flagOff);
    const response = await call("owner-a", "GET", `/api/consultations/${consultationId}`, undefined, { "X-Client-Id": "client-a" });
    expect(response.status).toBe(200);
    const body = (await response.json()) as { consultation: Record<string, unknown> };
    expect(body.consultation.id).toBe(consultationId);
    expect(body.consultation).not.toHaveProperty("answerHumanWritten");
  },
);

const answerEditRows = [
  { consultationId: "consultation-unwritten", disposition: "answer" },
  { consultationId: "consultation-edited", disposition: "human_edit" },
];

it.each(answerEditRows)(
  "returns the same response as main when the web screens flag is off, edit marks the answer as main does",
  async ({ consultationId, disposition }) => {
    const { call, database } = scenario(flagOff);
    const response = await call("owner-a", "PUT", `/api/consultations/${consultationId}/answer`, { body: "修正した回答" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ answer: { body: "修正した回答" } });
    expect(database.prepare("SELECT disposition FROM answers WHERE consultation_id=?").get(consultationId)).toEqual({ disposition });
  },
);

it("returns the same response as main when the web screens flag is off, GET /api/organizations/client-options answered as an unknown organization id", async () => {
  const { call } = scenario(flagOff);
  const response = await call("owner-a", "GET", "/api/organizations/client-options");
  expect(response.status).toBe(404);
  expect(await response.text()).toBe(JSON.stringify({ error: "not_found" }));
});
