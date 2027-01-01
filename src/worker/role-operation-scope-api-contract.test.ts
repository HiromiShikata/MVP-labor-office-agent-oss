import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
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
type Operation = "user-manage" | "organization-manage" | "role-manage";
type Case = {
  name: string;
  method: string;
  path: string;
  operation: Operation;
  body?: unknown;
  expected: number | number[];
  actor: "owner" | "superadmin" | "tenant" | "viewable" | "none";
  target?: "inside" | "outside";
};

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

const seed = async () => {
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
    .run("client-a", "Client A", "p", "m", "i", "e", now, "tenant-a", "client-b", "Client B", "p", "m", "i", "e", now, "tenant-b");
  database
    .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?)")
    .run("org-a", "tenant-a", "department", "Org A", null, now, now, "org-b", "tenant-a", "department", "Org B", null, now, now);
  database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?)").run("target-view", "org-a", "view-a", "org-a");
  database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("view-a", "org-a");
  return { database, db: makeD1(database) };
};

const cases: Case[] = [
  {
    name: "Owner POST users",
    method: "POST",
    path: "/api/users",
    operation: "user-manage",
    body: { name: "Created", email: "created@example.com", roleIds: [] },
    expected: 201,
    actor: "owner",
  },
  { name: "tenant user-manage GET users", method: "GET", path: "/api/users", operation: "user-manage", expected: 200, actor: "tenant" },
  { name: "viewable user-manage GET users", method: "GET", path: "/api/users", operation: "user-manage", expected: 200, actor: "viewable" },
  {
    name: "tenant PUT user roles",
    method: "PUT",
    path: "/api/users/target-view/roles",
    operation: "user-manage",
    body: { roleIds: [] },
    expected: 403,
    actor: "tenant",
  },
  {
    name: "tenant PUT user clients",
    method: "PUT",
    path: "/api/users/target-view/clients",
    operation: "user-manage",
    body: { clientIds: ["client-a"] },
    expected: 200,
    actor: "tenant",
  },
  {
    name: "viewable PUT user organizations outside view",
    method: "PUT",
    path: "/api/users/target-view/organizations",
    operation: "user-manage",
    body: { organizationIds: ["org-b"] },
    expected: 403,
    actor: "viewable",
    target: "outside",
  },
  {
    name: "viewable PUT organization views outside view",
    method: "PUT",
    path: "/api/users/target-view/organization-views",
    operation: "user-manage",
    body: { organizationIds: ["org-b"] },
    expected: 403,
    actor: "viewable",
    target: "outside",
  },
  {
    name: "Owner POST roles",
    method: "POST",
    path: "/api/roles",
    operation: "role-manage",
    body: { name: "Created role", scopes: [], operations: [] },
    expected: 201,
    actor: "owner",
  },
  {
    name: "tenant PUT role",
    method: "PUT",
    path: "/api/roles/target-role",
    operation: "role-manage",
    body: { name: "Updated role" },
    expected: 200,
    actor: "tenant",
  },
  { name: "tenant DELETE role", method: "DELETE", path: "/api/roles/target-role", operation: "role-manage", expected: 204, actor: "tenant" },
  { name: "viewable GET roles", method: "GET", path: "/api/roles", operation: "role-manage", expected: 200, actor: "viewable" },
  {
    name: "viewable POST roles refused",
    method: "POST",
    path: "/api/roles",
    operation: "role-manage",
    body: { name: "No", scopes: [], operations: [] },
    expected: 403,
    actor: "viewable",
  },
  {
    name: "viewable PUT roles refused",
    method: "PUT",
    path: "/api/roles/target-role",
    operation: "role-manage",
    body: { name: "No" },
    expected: 403,
    actor: "viewable",
  },
  { name: "viewable DELETE roles refused", method: "DELETE", path: "/api/roles/target-role", operation: "role-manage", expected: 403, actor: "viewable" },
  { name: "Owner GET organizations", method: "GET", path: "/api/organizations", operation: "organization-manage", expected: 200, actor: "owner" },
  { name: "tenant GET organization", method: "GET", path: "/api/organizations/org-a", operation: "organization-manage", expected: 200, actor: "tenant" },
  {
    name: "viewable GET organization outside view",
    method: "GET",
    path: "/api/organizations/org-b",
    operation: "organization-manage",
    expected: [403, 404],
    actor: "viewable",
    target: "outside",
  },
  {
    name: "tenant PUT organization",
    method: "PUT",
    path: "/api/organizations/org-a",
    operation: "organization-manage",
    body: { name: "Updated org" },
    expected: 200,
    actor: "tenant",
  },
  { name: "none-operation GET users refused", method: "GET", path: "/api/users", operation: "user-manage", expected: 403, actor: "none" },
  { name: "none-operation GET roles refused", method: "GET", path: "/api/roles", operation: "role-manage", expected: 403, actor: "none" },
  {
    name: "none-operation GET organizations refused",
    method: "GET",
    path: "/api/organizations",
    operation: "organization-manage",
    expected: 403,
    actor: "none",
  },
  {
    name: "tenant role manager cannot assign an operation it lacks",
    method: "PUT",
    path: "/api/users/target-view/roles",
    operation: "role-manage",
    body: { roleIds: ["target-role"] },
    expected: 403,
    actor: "tenant",
  },
  {
    name: "viewable role manager cannot assign a tenant-wide role",
    method: "PUT",
    path: "/api/users/target-view/roles",
    operation: "role-manage",
    body: { roleIds: ["target-role"] },
    expected: 403,
    actor: "viewable",
  },
  {
    name: "viewable role manager assigns within viewable organizations",
    method: "PUT",
    path: "/api/users/target-view/roles",
    operation: "role-manage",
    body: { roleIds: ["target-role"] },
    expected: 200,
    actor: "viewable",
  },
  {
    name: "owner cannot assign a role from another tenant",
    method: "PUT",
    path: "/api/users/staff-a/roles",
    operation: "user-manage",
    body: { roleIds: ["role-b"] },
    expected: 400,
    actor: "owner",
  },
];

describe("role operation scope API contract", { timeout: 120000 }, () => {
  it("enforces the operation, visibility, tenant, and delegation matrix", async () => {
    const failures: string[] = [];
    for (const testCase of cases) {
      const { db } = await seed();
      const owner = await login(db, "owner@example.com");
      const targetOperations = testCase.name.includes("assigns within viewable")
        ? [{ operation: "role-manage", visibility: "viewable-organizations" }]
        : testCase.name === "tenant PUT role" || testCase.name === "tenant DELETE role"
          ? [{ operation: "role-manage", visibility: "tenant" }]
          : [{ operation: "consultation-view", visibility: "tenant" }];
      const targetRole = await request(db, owner, "/api/roles", "POST", { name: "Target role", scopes: [], operations: targetOperations });
      expect(targetRole.status, testCase.name).toBe(201);
      const targetRoleId = ((await targetRole.json()) as { role: { id: string } }).role.id;
      await request(db, owner, "/api/users/staff-a/roles", "PUT", { roleIds: [targetRoleId] });
      const grants =
        testCase.actor === "tenant"
          ? [{ operation: testCase.operation, visibility: "tenant" }]
          : testCase.actor === "viewable"
            ? [{ operation: testCase.operation, visibility: "viewable-organizations" }]
            : [];
      if (grants.length) {
        const role = await request(db, owner, "/api/roles", "POST", { name: `${testCase.actor} grant`, scopes: [], operations: grants });
        expect(role.status, testCase.name).toBe(201);
        const roleId = ((await role.json()) as { role: { id: string } }).role.id;
        expect(
          (await request(db, owner, `/api/users/${testCase.actor === "viewable" ? "view-a" : "staff-a"}/roles`, "PUT", { roleIds: [roleId] })).status,
        ).toBe(200);
      }
      const email =
        testCase.actor === "owner"
          ? "owner@example.com"
          : testCase.actor === "superadmin"
            ? "admin@example.com"
            : testCase.actor === "viewable"
              ? "view@example.com"
              : testCase.actor === "none"
                ? "none@example.com"
                : "staff@example.com";
      const path = testCase.path.replace("target-role", targetRoleId);
      if (testCase.name.includes("another tenant")) {
        await databaseInsertOtherTenantRole(db);
      }
      const body = testCase.body === undefined ? undefined : JSON.parse(JSON.stringify(testCase.body).replaceAll("target-role", targetRoleId));
      const response = await request(db, await login(db, email), path, testCase.method, body);
      const accepted = Array.isArray(testCase.expected) ? testCase.expected : [testCase.expected];
      if (!accepted.includes(response.status)) failures.push(`${testCase.name}: expected ${accepted.join(" or ")}, got ${response.status}`);
    }
    expect(failures).toEqual([]);
  });

  it("returns SSO route failures and persists role create/update values", async () => {
    const { database, db } = await seed();
    const owner = await login(db, "owner@example.com");

    const start = await request(db, owner, "/api/auth/sso/start?tenantId=tenant-a", "GET");
    expect(start.status).toBe(404);
    await expect(start.json()).resolves.toEqual({ error: "sso_not_configured" });
    const callback = await request(db, owner, "/api/auth/sso/callback?state=missing&code=code", "GET");
    expect(callback.status).toBe(400);
    await expect(callback.json()).resolves.toEqual({ error: "state_invalid" });

    const created = await request(db, owner, "/api/roles", "POST", { name: "Contract role", scopes: ["user-and-role"] });
    expect(created.status).toBe(201);
    const createdBody = (await created.json()) as { role: { id: string; name: string; scopes: string[] } };
    expect(createdBody.role).toMatchObject({ name: "Contract role", scopes: ["user-and-role"] });
    const updated = await request(db, owner, `/api/roles/${createdBody.role.id}`, "PUT", { name: "Updated contract role", scopes: [] });
    expect(updated.status).toBe(200);
    await expect(updated.json()).resolves.toMatchObject({ role: { id: createdBody.role.id, name: "Updated contract role", scopes: [] } });
    expect(database.prepare("SELECT name FROM roles WHERE id=?").get(createdBody.role.id)).toEqual({ name: "Updated contract role" });
  });
});

const databaseInsertOtherTenantRole = async (db: D1) => {
  await db
    .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
    .bind("role-b", "tenant-b", "Other tenant role", "2026-12-27T00:00:00.000Z")
    .run();
};
