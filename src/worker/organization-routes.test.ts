import { webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { WebCryptoPasswordHasher } from "../adapter/crypto/WebCryptoPasswordHasher";
import app from "./index";

type Sqlite = {
  exec(sql: string): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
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
const migrations = fileURLToPath(new URL("../../migrations", import.meta.url));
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
      async all<T>() {
        return { results: database.prepare(sql).all(...values) as T[] };
      },
      async run() {
        return database.prepare(sql).run(...values);
      },
    };
    return statement;
  },
  async batch(statements) {
    for (const statement of statements) await statement.run();
    return [];
  },
});
const CREATED_AT = "2026-12-27T00:00:00.000Z";
const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrations)
    .filter((file) => file.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(`${migrations}/${name}`, "utf8"));
  const hash = await new WebCryptoPasswordHasher().hash("password");
  database
    .prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)")
    .run("tenant-a", "Tenant A", CREATED_AT, "tenant-b", "Tenant B", CREATED_AT);
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run(
      "owner-a",
      "tenant-a",
      "owner@example.com",
      hash,
      "Owner",
      CREATED_AT,
      "staff-a",
      "tenant-a",
      "staff@example.com",
      hash,
      null,
      CREATED_AT,
      "staff-b",
      "tenant-a",
      "other@example.com",
      hash,
      null,
      CREATED_AT,
      "owner-b",
      "tenant-b",
      "owner-b@example.com",
      hash,
      "Owner",
      CREATED_AT,
      "admin",
      null,
      "admin@example.com",
      hash,
      "SuperAdmin",
      CREATED_AT,
    );
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)")
    .run(
      "client-a",
      "Client A",
      "Chiba",
      "Katsuura",
      "Service",
      "1-9",
      CREATED_AT,
      "tenant-a",
      "client-b",
      "Client B",
      "Tokyo",
      "Chiyoda",
      "Retail",
      "1-9",
      CREATED_AT,
      "tenant-b",
    );
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("org-role", "tenant-a", "Organization", CREATED_AT);
  database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("org-role", "organization");
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-a", "org-role");
  database
    .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?),(?,?,?,?,?,?,?),(?,?,?,?,?,?,?)")
    .run(
      "org-a",
      "tenant-a",
      "department",
      "Dept A",
      null,
      CREATED_AT,
      CREATED_AT,
      "org-b",
      "tenant-a",
      "department",
      "Dept B",
      null,
      CREATED_AT,
      CREATED_AT,
      "org-x",
      "tenant-b",
      "department",
      "Dept X",
      null,
      CREATED_AT,
      CREATED_AT,
    );
  database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("staff-a", "org-a");
  return { database, db: makeD1(database) };
};
const login = async (db: D1, email: string) => {
  const response = await app.fetch(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password: "password" }),
    }),
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
      CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    } as never,
    {
      DB: db,
      TENANT_AUTH_ENABLED: "true",
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const request = (db: D1, cookie: string, path: string, method: string, body?: unknown, enabled = "true") =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    {
      DB: db,
      TENANT_AUTH_ENABLED: enabled,
      TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
      TWO_FACTOR_ISSUER: "Labor Office",
      LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
      LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
      LOGIN_THROTTLE_WINDOW_SECONDS: "60",
      LOGIN_THROTTLE_LOCK_SECONDS: "300",
    } as never,
  );

describe("organization routes", { timeout: 120000 }, () => {
  it("lists every tenant organization for the Owner with membership and view ids", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations", "GET");
    expect(response.status).toBe(200);
    const body = (await response.json()) as { organizations: Array<{ id: string }> };
    expect(body.organizations.map((organization) => organization.id)).toEqual(["org-a", "org-b"]);
    expect(body.organizations[0]).toEqual({
      id: "org-a",
      kind: "department",
      name: "Dept A",
      clientId: null,
      memberUserIds: ["staff-a"],
      viewerUserIds: [],
      createdAt: CREATED_AT,
      updatedAt: CREATED_AT,
    });
  });

  it("creates a department and a client organization bound to a client of the same tenant", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const department = await request(db, cookie, "/api/organizations", "POST", { kind: "department", name: "  Sales  " });
    expect(department.status).toBe(201);
    expect(await department.json()).toMatchObject({
      organization: { kind: "department", name: "Sales", clientId: null, memberUserIds: [], viewerUserIds: [] },
    });
    const client = await request(db, cookie, "/api/organizations", "POST", { kind: "client", clientId: "client-a" });
    expect(client.status).toBe(201);
    expect(await client.json()).toMatchObject({ organization: { kind: "client", name: "Client A", clientId: "client-a" } });
    expect(
      database
        .prepare("SELECT tenant_id,actor_user_id,action,status FROM audit_events WHERE target_path=? ORDER BY occurred_at DESC LIMIT 1")
        .get("/api/organizations"),
    ).toEqual({
      tenant_id: "tenant-a",
      actor_user_id: "owner-a",
      action: "POST /api/organizations",
      status: 201,
    });
  });

  it.each([
    [{ kind: "department", name: "" }, 400, "invalid_organization_name"],
    [{ kind: "department", name: "x".repeat(65) }, 400, "invalid_organization_name"],
    [{ kind: "client", clientId: "client-b" }, 400, "client_not_found"],
    [{ kind: "client", clientId: "client-a" }, 400, "client_already_organized"],
    [{ kind: "unknown" }, 400, "invalid_request"],
  ] as const)("rejects %j with %s", async (body, status, error) => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    if (error === "client_already_organized") await request(db, cookie, "/api/organizations", "POST", { kind: "client", clientId: "client-a" });
    const response = await request(db, cookie, "/api/organizations", "POST", body);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ error });
  });

  it("renames a department in the tenant and refuses to rename a client organization", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const renamed = await request(db, cookie, "/api/organizations/org-a", "PUT", { name: "Dept A2" });
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({ organization: { id: "org-a", name: "Dept A2" } });
    expect(database.prepare("SELECT name FROM organizations WHERE id=?").get("org-a")).toEqual({ name: "Dept A2" });
    const created = await request(db, cookie, "/api/organizations", "POST", { kind: "client", clientId: "client-a" });
    const clientOrganizationId = ((await created.json()) as { organization: { id: string } }).organization.id;
    const refused = await request(db, cookie, `/api/organizations/${clientOrganizationId}`, "PUT", { name: "Renamed" });
    expect(refused.status).toBe(400);
    await expect(refused.json()).resolves.toEqual({ error: "client_organization_not_renamable" });
  });

  it("does not reveal or change another tenant's organization", async () => {
    const { db, database } = await seed();
    const cookie = await login(db, "owner@example.com");
    const response = await request(db, cookie, "/api/organizations/org-x", "PUT", { name: "Hijacked" });
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "organization_not_found" });
    expect(database.prepare("SELECT name FROM organizations WHERE id=?").get("org-x")).toEqual({ name: "Dept X" });
  });

  it("replaces a user's membership and view grants for the Owner, and rejects other tenants' users and organizations", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const membership = await request(db, cookie, "/api/users/staff-b/organizations", "PUT", { organizationIds: ["org-a", "org-b"] });
    expect(membership.status).toBe(200);
    await expect(membership.json()).resolves.toEqual({ organizationIds: ["org-a", "org-b"] });
    const views = await request(db, cookie, "/api/users/staff-b/organization-views", "PUT", { organizationIds: ["org-b"] });
    expect(views.status).toBe(200);
    const listed = (await (await request(db, cookie, "/api/organizations", "GET")).json()) as {
      organizations: Array<{ id: string; memberUserIds: string[]; viewerUserIds: string[] }>;
    };
    expect(listed.organizations.find((organization) => organization.id === "org-b")).toMatchObject({ memberUserIds: ["staff-b"], viewerUserIds: ["staff-b"] });
    const otherUser = await request(db, cookie, "/api/users/owner-b/organizations", "PUT", { organizationIds: ["org-a"] });
    expect(otherUser.status).toBe(400);
    await expect(otherUser.json()).resolves.toEqual({ error: "user_not_found" });
    const otherOrganization = await request(db, cookie, "/api/users/staff-b/organization-views", "PUT", { organizationIds: ["org-x"] });
    expect(otherOrganization.status).toBe(400);
    await expect(otherOrganization.json()).resolves.toEqual({ error: "organization_not_found" });
  });

  it("shows a staff member only the organizations assigned to them and refuses the rest", async () => {
    const { db } = await seed();
    const cookie = await login(db, "staff@example.com");
    const listed = (await (await request(db, cookie, "/api/organizations", "GET")).json()) as { organizations: Array<{ id: string }> };
    expect(listed.organizations.map((organization) => organization.id)).toEqual(["org-a"]);
    const unassigned = await request(db, cookie, "/api/organizations/org-b", "PUT", { name: "Changed" });
    expect(unassigned.status).toBe(403);
    await expect(unassigned.json()).resolves.toEqual({ error: "organization_not_assigned" });
    const membership = await request(db, cookie, "/api/users/staff-b/organizations", "PUT", { organizationIds: ["org-b"] });
    expect(membership.status).toBe(403);
    await expect(membership.json()).resolves.toEqual({ error: "organization_not_assigned" });
    const ownDepartment = await request(db, cookie, "/api/organizations/org-a", "PUT", { name: "Dept A (staff)" });
    expect(ownDepartment.status).toBe(200);
  });

  it("lets a viewer read but not rename or re-grant an organization, and keeps rows the actor cannot manage", async () => {
    const { db, database } = await seed();
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("staff-b", "org-role");
    database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("staff-b", "org-a");
    database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("staff-b", "org-b");
    const viewer = await login(db, "other@example.com");
    const listed = (await (await request(db, viewer, "/api/organizations", "GET")).json()) as { organizations: Array<{ id: string }> };
    expect(listed.organizations.map((organization) => organization.id)).toEqual(["org-a", "org-b"]);
    const rename = await request(db, viewer, "/api/organizations/org-a", "PUT", { name: "Viewer rename" });
    expect(rename.status).toBe(403);
    await expect(rename.json()).resolves.toEqual({ error: "forbidden" });
    const staffCookie = await login(db, "staff@example.com");
    const replaced = await request(db, staffCookie, "/api/users/staff-b/organizations", "PUT", { organizationIds: [] });
    expect(replaced.status).toBe(200);
    expect(database.prepare("SELECT organization_id FROM organization_memberships WHERE user_id=? ORDER BY organization_id").all("staff-b")).toEqual([
      { organization_id: "org-b" },
    ]);
  });

  it("assigns the roles given at user creation so that a read-back shows them", async () => {
    const { db, database } = await seed();
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-a", "tenant-a", "Reader", CREATED_AT);
    const created = await request(db, await login(db, "owner@example.com"), "/api/users", "POST", {
      name: "Reader",
      email: "reader@example.com",
      roleIds: ["role-a"],
    });
    expect(created.status).toBe(201);
    const listed = (await (await request(db, await login(db, "owner@example.com"), "/api/users", "GET")).json()) as {
      users: Array<{ email: string; roleIds: string[] }>;
    };
    expect(listed.users.find((user) => user.email === "reader@example.com")?.roleIds).toEqual(["role-a"]);
  });

  it("refuses organization routes to a staff member without the organization scope and to a SuperAdmin", async () => {
    const { db } = await seed();
    const outsider = await request(db, await login(db, "other@example.com"), "/api/organizations", "GET");
    expect(outsider.status).toBe(403);
    await expect(outsider.json()).resolves.toEqual({ error: "forbidden" });
    const admin = await request(db, await login(db, "admin@example.com"), "/api/organizations", "POST", { kind: "department", name: "Nope" });
    expect(admin.status).toBe(403);
  });

  it("returns not found for organization routes when the tenant auth flag is off", async () => {
    const { db } = await seed();
    const response = await request(db, await login(db, "owner@example.com"), "/api/organizations", "GET", undefined, "false");
    expect(response.status).toBe(404);
  });

  it("does not log request bodies that carry no secret, and rejects malformed JSON", async () => {
    const log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    const { db } = await seed();
    const response = await app.fetch(
      new Request("http://localhost/api/organizations", {
        method: "POST",
        headers: { cookie: await login(db, "owner@example.com"), "content-type": "application/json" },
        body: "{",
      }),
      {
        DB: db,
        TENANT_AUTH_ENABLED: "true",
        TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
        TWO_FACTOR_ISSUER: "Labor Office",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
      } as never,
      {
        DB: db,
        TENANT_AUTH_ENABLED: "true",
        TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
        TWO_FACTOR_ISSUER: "Labor Office",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      } as never,
    );
    expect(response.status).toBe(400);
    expect(log).not.toHaveBeenCalledWith(expect.stringContaining("Dept"));
    log.mockRestore();
  });
});
