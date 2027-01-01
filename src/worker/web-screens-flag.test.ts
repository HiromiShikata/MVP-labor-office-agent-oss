import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};

const now = "2026-12-27T00:00:00.000Z";
const flagOff = "false";
const flagOn = "true";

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

type Actor = "owner-a" | "admin" | "client-user";

// Seeds one tenant with an Owner, a SuperAdmin, a client-company user bound to client-a
// (with a current consent and an unwritten answer), and the app env with WEB_SCREENS_ENABLED
// set only when the flag argument is given.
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
  run(
    "INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)",
    "consultation-unwritten",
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
    "answer-unwritten",
    "consultation-unwritten",
    "確認が必要です。",
    0.5,
    "answer",
    null,
    now,
  );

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
  return { call };
};

// Routes that do not exist on main. On main the app's notFound handler answers every
// unknown /api/ path with this status and text, so the flag-off response must match it.
const absentOnMainRoutes = [
  {
    name: "PUT /api/tenants/:id/owner",
    method: "PUT",
    path: "/api/tenants/tenant-a/owner",
    actor: "admin" as Actor,
    body: { ownerName: "Hanako", ownerEmail: "hanako@example.com" },
    flagOnStatus: 200,
    flagOnBody: { tenant: { id: "tenant-a" }, initialPassword: expect.any(String) },
  },
  {
    name: "GET /api/organizations/client-options",
    method: "GET",
    path: "/api/organizations/client-options",
    actor: "owner-a" as Actor,
    body: undefined,
    flagOffText: JSON.stringify({ error: "not_found" }),
    flagOnStatus: 200,
    flagOnBody: { clients: [{ id: "client-a" }, { id: "client-b" }] },
  },
  {
    name: "GET /api/users/assignable-clients",
    method: "GET",
    path: "/api/users/assignable-clients",
    actor: "owner-a" as Actor,
    body: undefined,
    flagOnStatus: 200,
    flagOnBody: { clients: [{ id: "client-a" }, { id: "client-b" }] },
  },
];

describe.each(absentOnMainRoutes)("$name", ({ method, path, actor, body, flagOffText }) => {
  it("returns the same response as main when the web screens flag is off", async () => {
    const { call } = scenario(flagOff);
    const response = await call(actor, method, path, body);
    expect(response.status).toBe(404);
    expect(await response.text()).toBe(flagOffText ?? "404 Not Found");
  });
});

describe.each(absentOnMainRoutes)("$name with the web screens flag on", ({ method, path, actor, body, flagOnStatus, flagOnBody }) => {
  it("returns the new behaviour when the web screens flag is on", async () => {
    const { call } = scenario(flagOn);
    const response = await call(actor, method, path, body);
    expect(response.status).toBe(flagOnStatus);
    expect(await response.json()).toMatchObject(flagOnBody);
  });
});

describe("GET /api/me shape", () => {
  it("returns the same response as main when the web screens flag is off", async () => {
    const { call } = scenario(flagOff);
    const response = await call("owner-a", "GET", "/api/me");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ id: "owner-a", tenantId: "tenant-a", email: "owner-a@example.com", role: "Owner" });
  });

  it("returns the new behaviour when the web screens flag is on", async () => {
    const { call } = scenario(flagOn);
    const response = await call("owner-a", "GET", "/api/me");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      id: "owner-a",
      tenantId: "tenant-a",
      email: "owner-a@example.com",
      role: "Owner",
      operations: expect.any(Array),
      kind: "office",
      clientId: null,
    });
  });
});

describe("tenant create and list without and with ownerName", () => {
  it("returns the same response as main when the web screens flag is off, creating a tenant without ownerName", async () => {
    const { call } = scenario(flagOff);
    const response = await call("admin", "POST", "/api/tenants", { name: "Gamma", ownerName: "Taro", ownerEmail: "taro@example.com" });
    expect(response.status).toBe(201);
    const body = (await response.json()) as { tenant: Record<string, unknown>; owner: { id: string; email: string }; initialPassword: string };
    expect(Object.keys(body.tenant).sort()).toEqual(["createdAt", "id", "name", "ownerEmail"]);
    expect(body).toMatchObject({ tenant: { name: "Gamma", ownerEmail: "taro@example.com" }, owner: { id: expect.any(String), email: "taro@example.com" } });
    expect(typeof body.initialPassword).toBe("string");
    const created = (await (await call("admin", "GET", "/api/tenants")).json()) as { tenants: Array<Record<string, unknown>> };
    expect(created.tenants.some((tenant) => "ownerName" in tenant)).toBe(false);
  });

  it("returns the new behaviour when the web screens flag is on, creating a tenant with ownerName", async () => {
    const { call } = scenario(flagOn);
    const response = await call("admin", "POST", "/api/tenants", { name: "Gamma", ownerName: "Taro", ownerEmail: "taro@example.com" });
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ tenant: { name: "Gamma", ownerName: "Taro", ownerEmail: "taro@example.com" } });
  });

  it("returns the same response as main when the web screens flag is off, listing tenants without ownerName", async () => {
    const { call } = scenario(flagOff);
    const response = await call("admin", "GET", "/api/tenants");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenants: [{ id: "tenant-a", name: "tenant-a", ownerEmail: "owner-a@example.com", createdAt: now }],
    });
  });

  it("returns the new behaviour when the web screens flag is on, listing tenants with ownerName", async () => {
    const { call } = scenario(flagOn);
    const response = await call("admin", "GET", "/api/tenants");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      tenants: [{ id: "tenant-a", name: "tenant-a", ownerName: "Owner A", ownerEmail: "owner-a@example.com", createdAt: now }],
    });
  });
});

describe("consultation approve on an unwritten answer", () => {
  const approvePath = "/api/consultations/consultation-unwritten/approve";
  const officeClientHeaders = { "X-Client-Id": "client-a" };

  it("returns the same response as main when the web screens flag is off", async () => {
    const { call } = scenario(flagOff);
    const response = await call("owner-a", "POST", approvePath, undefined, officeClientHeaders);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ consultationId: "consultation-unwritten", status: "replied" });
  });

  it("returns the new behaviour when the web screens flag is on", async () => {
    const { call } = scenario(flagOn);
    const response = await call("owner-a", "POST", approvePath, undefined, officeClientHeaders);
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({ error: "answer_not_written" });
  });
});

describe("employee event with an unknown procedure case, for a client-company user", () => {
  const body = { clientId: "client-a", kind: "join", employee: { name: "Hanako" }, procedureCaseId: "missing-procedure-case" };

  it("returns the same response as main when the web screens flag is off", async () => {
    const { call } = scenario(flagOff);
    const response = await call("client-user", "POST", "/api/employee-events", body);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "invalid_procedure_case" });
  });

  it("returns the new behaviour when the web screens flag is on", async () => {
    const { call } = scenario(flagOn);
    const response = await call("client-user", "POST", "/api/employee-events", body);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "not_found" });
  });
});
