import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
};
type D1 = {
  prepare(sql: string): {
    bind(...values: unknown[]): { first<T>(): Promise<T | null>; all<T>(): Promise<{ results: T[] }>; run(): Promise<unknown> };
    first<T>(): Promise<T | null>;
    all<T>(): Promise<{ results: T[] }>;
    run(): Promise<unknown>;
  };
  batch(statements: Array<{ run(): Promise<unknown> }>): Promise<unknown[]>;
};
type Operation = { operation: string; visibility: "tenant" | "viewable-organizations" };

const makeD1 = (database: Sqlite): D1 => ({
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
      async run() {
        return database.prepare(sql).run(...values);
      },
      async all<T>() {
        return { results: database.prepare(sql).all(...values) as T[] };
      },
    };
    return statement;
  },
  async batch(statements) {
    for (const statement of statements) await statement.run();
    return [];
  },
});

const env = (db: D1) => ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" }) as never;
const request = (db: D1, cookie: string, path: string, method: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env(db),
  );
const login = async (db: D1, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    env(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

const seed = () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  database
    .prepare(
      "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?)",
    )
    .run(
      "owner-a",
      "tenant-a",
      "owner@example.com",
      passwordHash,
      "Owner",
      now,
      "staff-a",
      "tenant-a",
      "staff@example.com",
      passwordHash,
      null,
      now,
      "view-a",
      "tenant-a",
      "view@example.com",
      passwordHash,
      null,
      now,
      "none-a",
      "tenant-a",
      "none@example.com",
      passwordHash,
      null,
      now,
      "target-view",
      "tenant-a",
      "target-view@example.com",
      passwordHash,
      null,
      now,
      "admin",
      null,
      "admin@example.com",
      passwordHash,
      "SuperAdmin",
      now,
    );
  database
    .prepare(
      "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run("tenant-a", "cus_tenant-a", "sub_tenant-a", "active", now, "2027-01-01T00:00:00.000Z", 0, now);
  database
    .prepare(
      "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run("tenant-b", "cus_tenant-b", "sub_tenant-b", "active", now, "2027-01-01T00:00:00.000Z", 0, now);
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "p", "m", "i", "e", now, "tenant-a", "client-b", "Client B", "p", "m", "i", "e", now);
  database
    .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?)")
    .run("org-a", "tenant-a", "department", "Org A", null, now, now, "org-b", "tenant-a", "department", "Org B", null, now, now);
  database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?)").run("target-view", "org-a", "view-a", "org-a");
  database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("view-a", "org-a");
  return { db: makeD1(database) };
};

const createRole = async (db: D1, ownerCookie: string, name: string, operations: Operation[]) => {
  const response = await request(db, ownerCookie, "/api/roles", "POST", { name, scopes: [], operations });
  expect(response.status).toBe(201);
  return ((await response.json()) as { role: { id: string } }).role.id;
};

const gaps = [
  {
    name: "G1 stored user-manage tenant blocks name-only role edit",
    actorOperations: [
      { operation: "role-manage", visibility: "tenant" },
      { operation: "user-manage", visibility: "viewable-organizations" },
    ] as Operation[],
    method: "PUT",
    expected: 403,
  },
  {
    name: "G2 stored user-manage tenant blocks role delete",
    actorOperations: [
      { operation: "role-manage", visibility: "tenant" },
      { operation: "user-manage", visibility: "viewable-organizations" },
    ] as Operation[],
    method: "DELETE",
    expected: 403,
  },
  {
    name: "G3 tenant role-manage assigns viewable role outside organizations",
    actorOperations: [{ operation: "role-manage", visibility: "tenant" }] as Operation[],
    method: "ASSIGN_OUTSIDE",
    expected: 200,
  },
  {
    name: "G5 role-manage cannot assign clients",
    actorOperations: [{ operation: "role-manage", visibility: "tenant" }] as Operation[],
    method: "CLIENTS",
    expected: 403,
  },
  {
    name: "G6 viewable user-manage cannot assign outside view",
    actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }] as Operation[],
    method: "ASSIGN_OUTSIDE",
    expected: 403,
  },
  {
    name: "R1 viewable user-manage cannot assign a role inside view",
    actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }] as Operation[],
    method: "ASSIGN_EMPTY_INSIDE",
    expected: 403,
  },
  {
    name: "G7 created user role must fit caller operations",
    actorOperations: [
      { operation: "user-manage", visibility: "tenant" },
      { operation: "role-manage", visibility: "viewable-organizations" },
    ] as Operation[],
    method: "CREATE_USER",
    expected: 403,
  },
  {
    name: "G8 role edit cannot add unheld user-manage tenant",
    actorOperations: [{ operation: "role-manage", visibility: "tenant" }] as Operation[],
    method: "PUT_OPERATIONS",
    expected: 403,
  },
  {
    name: "V1 viewable user-manage cannot create a user without organizations",
    actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }] as Operation[],
    method: "CREATE_USER_VIEWABLE",
    expected: 403,
  },
  {
    name: "V4 tenant user-manage can create a user without organizations",
    actorOperations: [{ operation: "user-manage", visibility: "tenant" }] as Operation[],
    method: "CREATE_USER_TENANT",
    expected: 201,
  },
  {
    name: "V5 viewable user-manage cannot create a user with a role",
    actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }] as Operation[],
    method: "CREATE_USER_VIEWABLE_WITH_ROLE",
    expected: 403,
  },
] as const;

describe("role operation scope gaps", { timeout: 120000 }, () => {
  it.each(gaps)("$name", async ({ actorOperations, method, expected }) => {
    const { db } = seed();
    const ownerCookie = await login(db, "owner@example.com");
    const actorRoleId = await createRole(db, ownerCookie, `${method} actor`, actorOperations);
    const actorUserId =
      method === "ASSIGN_EMPTY_INSIDE" || method === "CREATE_USER_VIEWABLE" || method === "CREATE_USER_VIEWABLE_WITH_ROLE" ? "view-a" : "staff-a";
    expect((await request(db, ownerCookie, `/api/users/${actorUserId}/roles`, "PUT", { roleIds: [actorRoleId] })).status).toBe(200);
    const actorCookie = await login(
      db,
      (method === "ASSIGN_OUTSIDE" || method === "ASSIGN_EMPTY_INSIDE" || method === "CREATE_USER_VIEWABLE" || method === "CREATE_USER_VIEWABLE_WITH_ROLE") &&
        actorOperations[0].visibility === "viewable-organizations"
        ? "view@example.com"
        : "staff@example.com",
    );
    let response: Response;

    if (method === "PUT" || method === "DELETE") {
      const targetRoleId = await createRole(db, ownerCookie, `${method} target`, [{ operation: "user-manage", visibility: "tenant" }]);
      response = await request(db, actorCookie, `/api/roles/${targetRoleId}`, method, method === "PUT" ? { name: "Renamed" } : undefined);
    } else if (method === "ASSIGN_OUTSIDE") {
      const targetRoleId = await createRole(db, ownerCookie, "viewable assigned role", [{ operation: "role-manage", visibility: "viewable-organizations" }]);
      response = await request(db, actorCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [targetRoleId] });
    } else if (method === "ASSIGN_EMPTY_INSIDE") {
      const targetRoleId = await createRole(db, ownerCookie, "empty assigned role", []);
      response = await request(db, actorCookie, "/api/users/target-view/roles", "PUT", { roleIds: [targetRoleId] });
    } else if (method === "CLIENTS") {
      response = await request(db, actorCookie, "/api/users/target-view/clients", "PUT", { clientIds: ["client-a"] });
    } else if (method === "CREATE_USER") {
      const targetRoleId = await createRole(db, ownerCookie, "tenant role for new user", [{ operation: "role-manage", visibility: "tenant" }]);
      response = await request(db, actorCookie, "/api/users", "POST", { name: "Created", email: "created-gap@example.com", roleIds: [targetRoleId] });
    } else if (method === "CREATE_USER_VIEWABLE_WITH_ROLE") {
      const targetRoleId = await createRole(db, ownerCookie, "empty role for viewable user", []);
      response = await request(db, actorCookie, "/api/users", "POST", {
        name: "Created",
        email: "created-viewable-with-role@example.com",
        roleIds: [targetRoleId],
      });
    } else if (method === "CREATE_USER_VIEWABLE" || method === "CREATE_USER_TENANT") {
      response = await request(db, actorCookie, "/api/users", "POST", { name: "Created", email: `${method.toLowerCase()}@example.com`, roleIds: [] });
    } else {
      const targetRoleId = await createRole(db, ownerCookie, "operations target", []);
      response = await request(db, actorCookie, `/api/roles/${targetRoleId}`, "PUT", {
        name: "Renamed",
        operations: [{ operation: "user-manage", visibility: "tenant" }],
      });
    }
    expect(response.status, await response.clone().text()).toBe(expected);
  });
});
