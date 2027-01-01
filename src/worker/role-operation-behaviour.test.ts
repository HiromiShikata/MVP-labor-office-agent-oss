import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ROLE_OPERATIONS, type RoleOperation, type RoleOperationGrant, type RoleOperationVisibility } from "../domain/role/role-operation";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};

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

const grant = (operation: RoleOperation, visibility: RoleOperationVisibility = "tenant"): RoleOperationGrant => ({ operation, visibility });
const viewable = (operation: RoleOperation) => grant(operation, "viewable-organizations");

const seed = async (staffGrants: readonly RoleOperationGrant[]) => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  const run = (sql: string, ...values: unknown[]) => database.prepare(sql).run(...values);
  for (const tenant of ["tenant-a", "tenant-b"]) run("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", tenant, tenant, now);
  for (const [id, tenant, role] of [
    ["owner-a", "tenant-a", "Owner"],
    ["staff-a", "tenant-a", null],
    ["inside", "tenant-a", null],
    ["outside", "tenant-a", null],
    ["admin", null, "SuperAdmin"],
  ])
    run("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, tenant, `${id}@example.com`, passwordHash, role, now);
  for (const [id, name, tenant] of [
    ["client-mine", "Mine", "tenant-a"],
    ["client-other", "Other", "tenant-a"],
    ["client-foreign", "Foreign", "tenant-b"],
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
      tenant,
    );
  run("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)", "staff-a", "client-mine");
  for (const id of ["org-a", "org-b"])
    run(
      "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
      id,
      "tenant-a",
      "department",
      id,
      null,
      now,
      now,
    );
  run("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?),(?,?)", "staff-a", "org-a", "inside", "org-a", "outside", "org-b");
  run("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)", "staff-a", "org-a");

  const env = { DB: makeD1(database), TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" } as never;
  const login = async (id: string) => {
    const response = await app.request(
      "/api/auth/login",
      { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email: `${id}@example.com`, password: "password" }) },
      env,
    );
    expect(response.status).toBe(200);
    return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
  };
  const call = async (id: string, method: string, path: string, body?: unknown) =>
    app.request(
      path,
      {
        method,
        headers: { cookie: await login(id), ...(body === undefined ? {} : { "content-type": "application/json" }) },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      env,
    );
  const createRole = async (name: string, operations: readonly RoleOperationGrant[]) => {
    const response = await call("owner-a", "POST", "/api/roles", { name, scopes: [], operations });
    expect(response.status).toBe(201);
    return ((await response.json()) as { role: { id: string } }).role.id;
  };
  if (staffGrants.length > 0) {
    const roleId = await createRole("Staff role", staffGrants);
    expect((await call("owner-a", "PUT", "/api/users/staff-a/roles", { roleIds: [roleId] })).status).toBe(200);
  }
  const count = (sql: string) => (database.prepare(sql).get() as { count: number }).count;
  return { call, createRole, count, run };
};

const clientIds = async (response: Response) => ((await response.json()) as { clients: Array<{ id: string }> }).clients.map((client) => client.id).sort();

describe("GET /api/users/assignable-clients", () => {
  it.each([
    ["the Owner", "owner-a", [], ["client-mine", "client-other"]],
    ["a tenant user-manage holder", "staff-a", [grant("user-manage")], ["client-mine", "client-other"]],
    ["a viewable user-manage holder", "staff-a", [viewable("user-manage")], ["client-mine"]],
  ])("returns the clients assignable by %s", async (_name, actor, grants, expected) => {
    const { call } = await seed(grants);
    const response = await call(actor, "GET", "/api/users/assignable-clients");
    expect(response.status).toBe(200);
    expect(await clientIds(response)).toEqual(expected);
  });

  it.each([
    ["a tenant organization-manage holder", [grant("organization-manage")]],
    ["a user without operations", []],
  ])("refuses %s, who cannot assign clients", async (_name, grants) => {
    const { call } = await seed(grants);
    expect((await call("staff-a", "GET", "/api/users/assignable-clients")).status).toBe(403);
  });

  it("refuses the SuperAdmin, who has no tenant", async () => {
    const { call } = await seed([]);
    expect((await call("admin", "GET", "/api/users/assignable-clients")).status).toBe(403);
  });
});

describe("GET /api/organizations/client-options", () => {
  it.each([
    ["the Owner", "owner-a", []],
    ["a tenant organization-manage holder", "staff-a", [grant("organization-manage")]],
  ])("lists the tenant's clients for %s", async (_name, actor, grants) => {
    const { call } = await seed(grants);
    const response = await call(actor, "GET", "/api/organizations/client-options");
    expect(response.status).toBe(200);
    expect(await clientIds(response)).toEqual(["client-mine", "client-other"]);
  });

  it.each([
    ["a viewable organization-manage holder", "staff-a", [viewable("organization-manage")]],
    ["a tenant user-manage holder", "staff-a", [grant("user-manage")]],
    ["a user without operations", "staff-a", []],
    ["the SuperAdmin", "admin", []],
  ])("returns 403 to %s", async (_name, actor, grants) => {
    const { call } = await seed(grants);
    expect((await call(actor, "GET", "/api/organizations/client-options")).status).toBe(403);
  });
});

const imports = [
  {
    path: "/api/users/import",
    csv: "name,email,role,organization\nTaro,taro@example.com,Target,",
    table: "users",
    operation: "user-manage" as const,
    viewableRefused: true,
  },
  {
    path: "/api/organizations/import",
    csv: "kind,name\ndepartment,Field",
    table: "organizations",
    operation: "organization-manage" as const,
    viewableRefused: true,
  },
  {
    path: "/api/clients/import",
    csv: "name,prefecture,municipality,industry,employee_band\nNew client,東京都,港区,小売,1-10",
    table: "clients",
    operation: "client-and-employee-register" as const,
    viewableRefused: false,
  },
];

describe.each(imports)("POST $path $operation requirement", ({ path, csv, table, operation, viewableRefused }) => {
  it.each([
    ["the Owner", "owner-a", []],
    ["a tenant operation holder", "staff-a", [grant(operation)]],
  ])("lets %s pass the permission check", async (_name, actor, grants) => {
    const { call, createRole } = await seed(grants);
    await createRole("Target", []);
    const response = await call(actor, "POST", path, { csv, confirm: false });
    expect(response.status).not.toBe(403);
  });

  const refusedRows: Array<[string, RoleOperationGrant[]]> = [
    ...(viewableRefused ? [["a viewable operation holder", [viewable(operation)]] as [string, RoleOperationGrant[]]] : []),
    [
      "a holder of the other management operations",
      [
        grant("data-upload"),
        ...(["user-manage", "organization-manage", "client-and-employee-register"] as const)
          .filter((other) => other !== operation)
          .map((other) => grant(other)),
      ],
    ],
    ["a user without operations", []],
  ];

  it.each(refusedRows)("returns 403 to %s and writes nothing", async (_name, grants) => {
    const { call, createRole, count } = await seed(grants);
    await createRole("Target", []);
    const before = count(`SELECT COUNT(*) AS count FROM ${table}`);
    expect((await call("staff-a", "POST", path, { csv, confirm: true })).status).toBe(403);
    expect(count(`SELECT COUNT(*) AS count FROM ${table}`)).toBe(before);
  });

  it.runIf(!viewableRefused)("accepts a viewable operation holder and writes the rows", async () => {
    const { call, createRole, count } = await seed([viewable(operation)]);
    await createRole("Target", []);
    const before = count(`SELECT COUNT(*) AS count FROM ${table}`);
    const response = await call("staff-a", "POST", path, { csv, confirm: true });
    expect(response.status).toBe(200);
    expect(count(`SELECT COUNT(*) AS count FROM ${table}`)).toBe(before + 1);
  });
});

describe("user import role limit", () => {
  it.each([
    ["holds the role's operation with the same visibility", [viewable("consultation-view")], [viewable("consultation-view")], 200, 1],
    ["holds the role's operation with a wider visibility", [grant("consultation-view")], [viewable("consultation-view")], 200, 1],
    ["does not hold the role's operation", [], [viewable("consultation-view")], 422, 0],
    ["holds the role's operation with a narrower visibility", [viewable("consultation-view")], [grant("consultation-view")], 422, 0],
  ])("when the importer %s", async (_name, actorGrants, roleGrants, status, created) => {
    const { call, createRole, count } = await seed([grant("user-manage"), grant("role-manage"), ...actorGrants]);
    await createRole("Target", roleGrants);
    const response = await call("staff-a", "POST", "/api/users/import", {
      csv: "name,email,role,organization\nTaro,taro@example.com,Target,",
      confirm: true,
    });
    expect(response.status).toBe(status);
    expect(count("SELECT COUNT(*) AS count FROM users WHERE email='taro@example.com'")).toBe(created);
  });

  it("rejects assigning a role without role-manage", async () => {
    const { call, createRole, count } = await seed([grant("user-manage")]);
    await createRole("Target", []);
    const response = await call("staff-a", "POST", "/api/users/import", {
      csv: "name,email,role,organization\nTaro,taro@example.com,Target,",
      confirm: true,
    });
    expect(response.status).toBe(422);
    expect(count("SELECT COUNT(*) AS count FROM users WHERE email='taro@example.com'")).toBe(0);
  });
});

describe.each([
  ["organizations", "organization_memberships"],
  ["organization-views", "organization_view_grants"],
])("PUT /api/users/:id/%s by a user-manage holder without organization-manage", (segment, table) => {
  it.each([
    ["tenant user-manage on any user", [grant("user-manage")], "outside", "org-b"],
    ["viewable user-manage on a user in a viewable organization", [viewable("user-manage")], "inside", "org-a"],
  ])("accepts %s", async (_name, grants, target, organizationId) => {
    const { call, count } = await seed(grants);
    const response = await call("staff-a", "PUT", `/api/users/${target}/${segment}`, { organizationIds: [organizationId] });
    expect(response.status).toBe(200);
    expect(count(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id='${target}' AND organization_id='${organizationId}'`)).toBe(1);
  });

  it.each([
    ["viewable user-manage on a user outside the viewable organizations", [viewable("user-manage")], "outside", "org-a"],
    ["a role-manage holder", [grant("role-manage")], "inside", "org-b"],
    ["a user without operations", [], "inside", "org-b"],
  ])("rejects %s", async (_name, grants, target, organizationId) => {
    const { call, count } = await seed(grants);
    const snapshot = () => count(`SELECT COUNT(*) AS count FROM ${table} WHERE user_id='${target}' AND organization_id='${organizationId}'`);
    const before = snapshot();
    const response = await call("staff-a", "PUT", `/api/users/${target}/${segment}`, { organizationIds: [organizationId] });
    expect(response.status).toBe(403);
    expect(snapshot()).toBe(before);
  });
});

describe("GET /api/users by organization-manage", () => {
  it("lists every tenant user for a tenant organization-manage holder", async () => {
    const { call } = await seed([grant("organization-manage")]);
    const response = await call("staff-a", "GET", "/api/users");
    expect(response.status).toBe(200);
    const ids = ((await response.json()) as { users: Array<{ id: string }> }).users.map((user) => user.id);
    expect(ids.sort()).toEqual(["inside", "outside", "owner-a", "staff-a"]);
  });

  it("refuses a holder of an unrelated operation", async () => {
    const { call } = await seed([grant("data-upload")]);
    expect((await call("staff-a", "GET", "/api/users")).status).toBe(403);
  });
});

describe("GET /api/users refuses organization management without user management", () => {
  it.each([
    ["a tenant organization-manage holder", "operation"],
    ["a holder of the legacy organization scope", "scope"],
  ] as const)("refuses %s with 403 and no user list", async (_name, kind) => {
    const { call, createRole, run } = await seed(kind === "operation" ? [grant("organization-manage")] : []);
    if (kind === "scope") {
      const roleId = await createRole("Legacy organization scope role", []);
      run("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)", roleId, "organization");
      expect((await call("owner-a", "PUT", "/api/users/staff-a/roles", { roleIds: [roleId] })).status).toBe(200);
    }
    const response = await call("staff-a", "GET", "/api/users");
    const text = await response.text();
    expect(response.status).toBe(403);
    expect(text).not.toMatch(/"email"\s*:/);
    expect(text).not.toContain("@example.com");
  });
});

describe("GET /api/users by a viewable-organizations role-manage holder", () => {
  it("lists only the users of the viewable organizations, so the holder can pick an assignee", async () => {
    const { call } = await seed([viewable("role-manage")]);
    const response = await call("staff-a", "GET", "/api/users");
    expect(response.status).toBe(200);
    const ids = ((await response.json()) as { users: Array<{ id: string }> }).users.map((user) => user.id);
    expect(ids.sort()).toEqual(["inside", "staff-a"]);
  });

  it("cannot create a user, because creating a user needs user-manage at tenant scope", async () => {
    const { call, count } = await seed([viewable("role-manage")]);
    const before = count("SELECT COUNT(*) AS count FROM users WHERE tenant_id='tenant-a'");
    const response = await call("staff-a", "POST", "/api/users", { email: "new-user@example.com", name: "New", role: null, organizationIds: [] });
    expect(response.status).toBe(403);
    expect(count("SELECT COUNT(*) AS count FROM users WHERE tenant_id='tenant-a'")).toBe(before);
  });
});

describe("GET /api/me operations", () => {
  it.each([
    ["SuperAdmin", "admin", [], []],
    ["Owner", "owner-a", [], ROLE_OPERATIONS.map((operation) => grant(operation))],
    ["a role user", "staff-a", [viewable("consultation-view"), grant("data-upload")], [viewable("consultation-view"), grant("data-upload")]],
    ["a user without roles", "staff-a", [], []],
  ])("returns the operations of %s", async (_name, actor, grants, expected) => {
    const { call } = await seed(grants);
    const response = await call(actor, "GET", "/api/me");
    expect(response.status).toBe(200);
    expect(((await response.json()) as { operations: unknown }).operations).toEqual(expected);
  });
});

describe("tenant settings API", () => {
  it.each([
    ["admin", 403],
    ["owner-a", 200],
    ["staff-a", 403],
  ])("answers %s with %i", async (actor, status) => {
    const { call } = await seed(ROLE_OPERATIONS.map((operation) => grant(operation)));
    expect((await call(actor, "GET", "/api/tenant/settings")).status).toBe(status);
  });
});

describe("GET /api/procedures by the second listed operation", () => {
  const listed = async (grants: readonly RoleOperationGrant[]) => {
    const { call, run } = await seed(grants);
    run(
      "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
      "org-client",
      "tenant-a",
      "client",
      null,
      "client-mine",
      now,
      now,
    );
    run("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)", "staff-a", "org-client");
    for (const clientId of ["client-mine", "client-other"]) {
      run("INSERT INTO employees(id,client_id,display_name) VALUES (?,?,?)", `employee-${clientId}`, clientId, "架空 太郎");
      run(
        "INSERT INTO procedure_cases(id,client_id,employee_id,kind,status,event_date,created_at) VALUES (?,?,?,?,?,?,?)",
        `procedure-${clientId}`,
        clientId,
        `employee-${clientId}`,
        "social_insurance_acquisition",
        "drafted",
        "2027-01-15",
        now,
      );
    }
    return call;
  };

  it("lists only procedures of viewable organizations for a viewable procedure-approve holder, with the employee name", async () => {
    const call = await listed([viewable("procedure-approve")]);
    const list = (await (await call("staff-a", "GET", "/api/procedures")).json()) as { procedures: Array<{ id: string }> };
    expect(list.procedures.map((item) => item.id)).toEqual(["procedure-client-mine"]);
    const detail = await call("staff-a", "GET", "/api/procedures/procedure-client-mine?clientId=client-mine");
    expect(await detail.json()).toMatchObject({ procedureCase: { employeeName: "架空 太郎" } });
    expect((await call("staff-a", "GET", "/api/procedures/procedure-client-other?clientId=client-other")).status).toBe(403);
  });

  it("refuses a holder of an unrelated operation", async () => {
    const call = await listed([viewable("consultation-view")]);
    expect((await call("staff-a", "GET", "/api/procedures")).status).toBe(403);
  });
});

describe("GET /api/clients by client-and-employee-register", () => {
  it.each([
    ["the Owner", "owner-a", [], ["client-mine", "client-other"]],
    ["a tenant holder", "staff-a", [grant("client-and-employee-register")], ["client-mine", "client-other"]],
    ["a viewable holder", "staff-a", [viewable("client-and-employee-register")], ["client-other"]],
    ["a user without the operation", "staff-a", [], ["client-mine"]],
  ] as const)("lists the clients visible to %s", async (_name, actor, grants, expected) => {
    const { call, run } = await seed(grants);
    run(
      "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
      "org-client",
      "tenant-a",
      "client",
      null,
      "client-other",
      now,
      now,
    );
    run("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)", "staff-a", "org-client");
    const response = await call(actor, "GET", "/api/clients");
    expect(response.status).toBe(200);
    expect(await clientIds(response)).toEqual(expected);
  });
});
