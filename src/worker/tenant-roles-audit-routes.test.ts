import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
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
type Role = { id: string; name: string; scopes: string[] };
type RoleResponseBody = { role: Role };
type RoleListBody = { roles: Role[] };
type UserListBody = { users: Array<{ id: string; email: string; fixedRole: string | null; roleIds: string[]; clientIds: string[] }> };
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
        return database.prepare(sql).run(...values);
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
const env = (db: D1LikeDatabase) => ({ DB: db, TENANT_AUTH_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" }) as never;
const flagOff = { TENANT_AUTH_ENABLED: "false", BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } as never;
const seed = async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
  const { image, passwordHash } = migratedTemplate();
  const database = new DatabaseSync(":memory:");
  database.deserialize(image);
  const now = "2026-12-27T00:00:00.000Z";
  database.prepare("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?),(?,?,?)").run("tenant-a", "Tenant A", now, "tenant-b", "Tenant B", now);
  database
    .prepare(
      "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run("tenant-a", "cus_a", "sub_a", "active", now, "2027-01-01T00:00:00.000Z", 0, now);
  database
    .prepare(
      "INSERT INTO tenant_subscriptions(tenant_id,stripe_customer_id,stripe_subscription_id,status,current_period_start,current_period_end,cancel_at_period_end,updated_at) VALUES (?,?,?,?,?,?,?,?)",
    )
    .run("tenant-b", "cus_b", "sub_b", "active", now, "2027-01-01T00:00:00.000Z", 0, now);
  database
    .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)")
    .run("client-a", "Client A", "p", "m", "i", "e", now, "tenant-a", "client-b", "Client B", "p", "m", "i", "e", now, "tenant-b");
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
    .run("owner-a", "tenant-a", "owner@example.com", passwordHash, "Owner", now, "owner-b", "tenant-b", "other@example.com", passwordHash, "Owner", now);
  database
    .prepare("INSERT INTO procedure_cases(id,client_id,kind,status,created_at) VALUES (?,?,?,?,?)")
    .run("procedure-a", "client-a", "acquisition", "drafted", now);
  return { database, db: createD1Database(database), passwordHash };
};
const login = async (db: D1LikeDatabase, email: string) => {
  const response = await app.request(
    "/api/auth/login",
    { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email, password: "password" }) },
    env(db),
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};
const request = (db: D1LikeDatabase, cookie: string, path: string, method: string, body?: unknown) =>
  app.request(
    path,
    {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    },
    env(db),
  );
const insertUser = (database: SqliteDatabase, id: string, email: string, passwordHash: string) =>
  database
    .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
    .run(id, "tenant-a", email, passwordHash, null, "2026-12-27T00:00:00.000Z");
const insertRole = (database: SqliteDatabase, id: string, name: string, scopes: string[]) => {
  database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run(id, "tenant-a", name, "2026-12-27T00:00:00.000Z");
  for (const scope of scopes) database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run(id, scope);
};
const assignRole = (database: SqliteDatabase, userId: string, roleId: string) =>
  database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run(userId, roleId);
const assignClient = (database: SqliteDatabase, userId: string, clientId: string) =>
  database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run(userId, clientId);

describe("tenant role and user APIs", () => {
  it("allows an Owner to use every scope and assign any tenant role and client", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member-a", "tenant-a", "member@example.com", passwordHash, null, "2026-12-27T00:00:00.000Z");
    const cookie = await login(db, "owner@example.com");
    const created = await request(db, cookie, "/api/roles", "POST", {
      name: "All permissions",
      scopes: ["consultation", "procedure", "grant", "client", "user-and-role", "subscription-and-billing", "audit-log-view"],
    });
    expect(created.status).toBe(201);
    const role = ((await created.json()) as RoleResponseBody).role;
    expect((await request(db, cookie, "/api/users/member-a/roles", "PUT", { roleIds: [role.id] })).status).toBe(200);
    expect((await request(db, cookie, "/api/users/member-a/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
  });

  it("binds role creation to the actor grant and leaves denied creates absent", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member-a", "tenant-a", "member@example.com", passwordHash, null, "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("grant-role", "tenant-a", "Grant", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?),(?,?)").run("grant-role", "user-and-role", "grant-role", "procedure");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member-a", "grant-role");
    const cookie = await login(db, "member@example.com");
    expect((await request(db, cookie, "/api/roles", "POST", { name: "Procedure only", scopes: ["procedure"] })).status).toBe(201);
    for (const scopes of [["consultation"], ["procedure", "consultation"]]) {
      const response = await request(db, cookie, "/api/roles", "POST", { name: `Denied ${scopes.join("-")}`, scopes });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({ error: "scope_not_granted" });
    }
    const roles = (await (await request(db, cookie, "/api/roles", "GET")).json()) as RoleListBody;
    expect(roles.roles.map(({ name }) => name)).toEqual(["Grant", "Procedure only"]);
  });

  it("binds role update and delete to the actor grant", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member-a", "tenant-a", "member@example.com", passwordHash, null, "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?),(?,?,?,?)")
      .run("procedure-role", "tenant-a", "Procedure", "2026-12-27T00:00:00.000Z", "consultation-role", "tenant-a", "Consultation", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?),(?,?),(?,?)")
      .run("procedure-role", "procedure", "procedure-role", "user-and-role", "consultation-role", "consultation");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member-a", "procedure-role");
    const cookie = await login(db, "member@example.com");
    for (const [method, path, body] of [
      ["PUT", "/api/roles/consultation-role", { name: "Changed", scopes: ["consultation"] }],
      ["DELETE", "/api/roles/consultation-role", undefined],
      ["PUT", "/api/roles/procedure-role", { name: "Too broad", scopes: ["procedure", "consultation"] }],
    ] as const) {
      const response = await request(db, cookie, path, method, body);
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({ error: "scope_not_granted" });
    }
    expect((await request(db, cookie, "/api/roles/procedure-role", "PUT", { name: "Procedure renamed", scopes: ["procedure"] })).status).toBe(200);
    const deleteResponse = await request(db, cookie, "/api/roles/procedure-role", "DELETE");
    expect(deleteResponse.status).toBe(403);
    await expect(deleteResponse.json()).resolves.toEqual({ error: "forbidden" });
    expect(database.prepare("SELECT id FROM roles WHERE id=?").get("procedure-role")).toEqual({ id: "procedure-role" });
    const rolesResponse = await request(db, cookie, "/api/roles", "GET");
    expect(rolesResponse.status).toBe(403);
    await expect(rolesResponse.json()).resolves.toEqual({ error: "forbidden" });
  });

  it("binds user role replacement to the actor grant", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
      .run(
        "member-a",
        "tenant-a",
        "member@example.com",
        passwordHash,
        null,
        "2026-12-27T00:00:00.000Z",
        "target-a",
        "tenant-a",
        "target@example.com",
        passwordHash,
        null,
        "2026-12-27T00:00:00.000Z",
      );
    database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?),(?,?,?,?)")
      .run("procedure-role", "tenant-a", "Procedure", "2026-12-27T00:00:00.000Z", "consultation-role", "tenant-a", "Consultation", "2026-12-27T00:00:00.000Z");
    database
      .prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?),(?,?),(?,?)")
      .run("procedure-role", "procedure", "procedure-role", "user-and-role", "consultation-role", "consultation");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?),(?,?)").run("member-a", "procedure-role", "target-a", "consultation-role");
    const cookie = await login(db, "member@example.com");
    for (const roleIds of [[]]) {
      const response = await request(db, cookie, "/api/users/target-a/roles", "PUT", { roleIds });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({ error: "scope_not_granted" });
      expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "consultation-role" }]);
    }
    expect((await request(db, cookie, "/api/users/target-a/roles", "PUT", { roleIds: ["consultation-role"] })).status).toBe(200);
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "consultation-role" }]);
    const deniedReplacement = await request(db, cookie, "/api/users/target-a/roles", "PUT", { roleIds: ["procedure-role"] });
    expect(deniedReplacement.status).toBe(403);
    await expect(deniedReplacement.json()).resolves.toEqual({ error: "scope_not_granted" });
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "consultation-role" }]);
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member-a", "consultation-role");
    expect((await request(db, cookie, "/api/users/target-a/roles", "PUT", { roleIds: ["procedure-role"] })).status).toBe(200);
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "procedure-role" }]);
  });

  it("binds user client replacement to the actor viewable clients", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?)")
      .run(
        "member-a",
        "tenant-a",
        "member@example.com",
        passwordHash,
        null,
        "2026-12-27T00:00:00.000Z",
        "target-a",
        "tenant-a",
        "target@example.com",
        passwordHash,
        null,
        "2026-12-27T00:00:00.000Z",
      );
    database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
      .run("procedure-role", "tenant-a", "Procedure", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?),(?,?)").run("procedure-role", "procedure", "procedure-role", "user-and-role");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member-a", "procedure-role");
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
      .run("client-c", "Client C", "p", "m", "i", "e", "2026-12-27T00:00:00.000Z", "tenant-a");
    database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("member-a", "client-a");
    const cookie = await login(db, "member@example.com");
    for (const clientIds of [["client-c"], []]) {
      if (clientIds.length === 0) database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("target-a", "client-c");
      const response = await request(db, cookie, "/api/users/target-a/clients", "PUT", { clientIds });
      expect(response.status).toBe(403);
      await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
      expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-a")).toEqual(
        clientIds.length === 0 ? [{ client_id: "client-c" }] : [],
      );
    }
    const deniedReplacement = await request(db, cookie, "/api/users/target-a/clients", "PUT", { clientIds: ["client-a"] });
    expect(deniedReplacement.status).toBe(403);
    await expect(deniedReplacement.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-a")).toEqual([{ client_id: "client-c" }]);
    database.prepare("INSERT INTO user_clients(user_id,client_id) VALUES (?,?)").run("member-a", "client-c");
    expect((await request(db, cookie, "/api/users/target-a/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
    await expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-a")).toEqual([{ client_id: "client-a" }]);
  });

  it("denies a user whose last role was removed from roles and procedures", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertRole(database, "member-role-a", "Member role A", ["user-and-role"]);
    insertRole(database, "member-role-b", "Member role B", ["user-and-role"]);
    assignRole(database, "member-a", "member-role-a");
    assignRole(database, "member-a", "member-role-b");
    const memberCookie = await login(db, "member@example.com");
    const ownerCookie = await login(db, "owner@example.com");
    expect((await request(db, memberCookie, "/api/roles/member-role-a", "DELETE")).status).toBe(204);
    expect((await request(db, ownerCookie, "/api/users/member-a/roles", "PUT", { roleIds: [] })).status).toBe(200);
    expect((await request(db, memberCookie, "/api/roles", "GET")).status).toBe(403);
    expect((await request(db, memberCookie, "/api/procedures", "GET")).status).toBe(403);
  });

  it("allows a user-and-role holder to list roles", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertRole(database, "member-role", "Member role", ["user-and-role"]);
    assignRole(database, "member-a", "member-role");
    expect((await request(db, await login(db, "member@example.com"), "/api/roles", "GET")).status).toBe(200);
  });

  it("forbids a consultation-only member from updating or deleting a consultation role", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertRole(database, "consultation-member-role", "Consultation member", ["consultation"]);
    insertRole(database, "target-role", "Target role", ["consultation"]);
    assignRole(database, "member-a", "consultation-member-role");
    const cookie = await login(db, "member@example.com");

    const updateResponse = await request(db, cookie, "/api/roles/target-role", "PUT", { name: "Changed", scopes: ["consultation"] });
    expect(updateResponse.status).toBe(403);
    await expect(updateResponse.json()).resolves.toEqual({ error: "forbidden" });
    expect(database.prepare("SELECT name FROM roles WHERE id=?").get("target-role")).toEqual({ name: "Target role" });
    expect(database.prepare("SELECT scope FROM role_scopes WHERE role_id=?").all("target-role")).toEqual([{ scope: "consultation" }]);

    const deleteResponse = await request(db, cookie, "/api/roles/target-role", "DELETE");
    expect(deleteResponse.status).toBe(403);
    await expect(deleteResponse.json()).resolves.toEqual({ error: "forbidden" });
    expect(database.prepare("SELECT id FROM roles WHERE id=?").get("target-role")).toEqual({ id: "target-role" });
  });

  it("returns the Basic auth challenge for unauthenticated flag-off role, user, and audit requests", async () => {
    for (const path of ["/api/roles", "/api/users", "/api/audit-events"]) {
      const response = await app.request(path, {}, flagOff);
      const body = await response.text();
      expect({ status: response.status, body }).toEqual({ status: 401, body: "Unauthorized" });
    }
  });

  it("returns 404 for role and user routes with valid credentials while the flag is off", async () => {
    const authorization = `Basic ${btoa("office:secret")}`;
    const requestOptions = { headers: { authorization } };
    const unknownRoute = await app.request("/api/does-not-exist", requestOptions, flagOff);
    for (const path of ["/api/roles", "/api/users", "/api/audit-events"]) {
      const response = await app.request(path, requestOptions, flagOff);
      expect(response.status).toBe(unknownRoute.status);
    }
  });

  it("allows a user-and-role holder to update and delete a same-tenant role", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertRole(database, "member-role", "Member role", ["user-and-role", "procedure"]);
    insertRole(database, "target-role", "Target role", ["procedure"]);
    assignRole(database, "member-a", "member-role");
    const cookie = await login(db, "member@example.com");

    const updateResponse = await request(db, cookie, "/api/roles/target-role", "PUT", { name: "Changed", scopes: ["procedure"] });
    expect(updateResponse.status).toBe(200);
    const deleteResponse = await request(db, cookie, "/api/roles/target-role", "DELETE");
    expect(deleteResponse.status).toBe(204);
  });

  it("denies role replacement when the actor cannot see an existing role scope", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertUser(database, "target-a", "target@example.com", passwordHash);
    insertRole(database, "procedure-role", "Procedure", ["user-and-role", "procedure"]);
    insertRole(database, "subscription-role", "Subscription", ["user-and-role", "subscription-and-billing"]);
    assignRole(database, "member-a", "procedure-role");
    assignRole(database, "target-a", "subscription-role");
    const response = await request(db, await login(db, "member@example.com"), "/api/users/target-a/roles", "PUT", { roleIds: ["procedure-role"] });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "scope_not_granted" });
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "subscription-role" }]);
  });

  it("allows role replacement when the actor holds every existing and requested scope", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertUser(database, "target-a", "target@example.com", passwordHash);
    insertRole(database, "procedure-role", "Procedure", ["user-and-role", "procedure"]);
    insertRole(database, "subscription-role", "Subscription", ["user-and-role", "subscription-and-billing"]);
    insertRole(database, "all-role", "All", ["user-and-role", "procedure", "subscription-and-billing"]);
    assignRole(database, "member-a", "all-role");
    assignRole(database, "target-a", "subscription-role");
    const response = await request(db, await login(db, "member@example.com"), "/api/users/target-a/roles", "PUT", { roleIds: ["procedure-role"] });
    expect(response.status).toBe(200);
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "procedure-role" }]);
  });

  it("allows replacing a role with another role of an equal scope set", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertUser(database, "target-a", "target@example.com", passwordHash);
    insertRole(database, "old-procedure-role", "Old procedure", ["procedure"]);
    insertRole(database, "new-procedure-role", "New procedure", ["user-and-role", "procedure"]);
    assignRole(database, "member-a", "new-procedure-role");
    assignRole(database, "target-a", "old-procedure-role");
    const response = await request(db, await login(db, "member@example.com"), "/api/users/target-a/roles", "PUT", { roleIds: ["new-procedure-role"] });
    expect(response.status).toBe(200);
    expect(database.prepare("SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id").all("target-a")).toEqual([{ role_id: "new-procedure-role" }]);
  });

  it("denies client replacement when the target has an invisible existing client", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertUser(database, "target-a", "target@example.com", passwordHash);
    insertRole(database, "member-role", "Member role", ["user-and-role"]);
    assignRole(database, "member-a", "member-role");
    database
      .prepare("INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)")
      .run("client-a2", "Client A2", "p", "m", "i", "e", "2026-12-27T00:00:00.000Z", "tenant-a");
    assignClient(database, "member-a", "client-a");
    assignClient(database, "target-a", "client-a2");
    const response = await request(db, await login(db, "member@example.com"), "/api/users/target-a/clients", "PUT", { clientIds: ["client-a"] });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=? ORDER BY client_id").all("target-a")).toEqual([{ client_id: "client-a2" }]);
  });

  it("allows removing a client the actor can view", async () => {
    const { db, database, passwordHash } = await seed();
    insertUser(database, "member-a", "member@example.com", passwordHash);
    insertUser(database, "target-a", "target@example.com", passwordHash);
    insertRole(database, "member-role", "Member role", ["user-and-role"]);
    assignRole(database, "member-a", "member-role");
    assignClient(database, "member-a", "client-a");
    assignClient(database, "target-a", "client-a");
    const response = await request(db, await login(db, "member@example.com"), "/api/users/target-a/clients", "PUT", { clientIds: [] });
    expect(response.status).toBe(200);
    await expect(response.json()).resolves.toEqual({ clientIds: [] });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-a")).toEqual([]);
  });

  it("keeps not-found ordering for a granted user-and-role holder", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member-a", "tenant-a", "member@example.com", passwordHash, null, "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run("role-a", "tenant-a", "Role", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("role-a", "user-and-role");
    database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("member-a", "role-a");
    const cookie = await login(db, "member@example.com");
    expect((await request(db, cookie, "/api/users/unknown/roles", "PUT", { roleIds: [] })).status).toBe(404);
    await expect((await request(db, cookie, "/api/users/member-a/roles", "PUT", { roleIds: ["owner-role"] })).json()).resolves.toEqual({
      error: "role_not_found",
    });
  });

  it("creates, lists, replaces, and idempotently deletes a role", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const created = await request(db, cookie, "/api/roles", "POST", { name: "Reviewer", scopes: ["consultation"] });
    expect(created.status).toBe(201);
    const role = ((await created.json()) as RoleResponseBody).role;
    expect(role).toMatchObject({ name: "Reviewer", scopes: ["consultation"] });
    const listedRoles = (await (await request(db, cookie, "/api/roles", "GET")).json()) as RoleListBody;
    expect(listedRoles.roles).toContainEqual(role);
    const updated = await request(db, cookie, `/api/roles/${role.id}`, "PUT", { name: "Procedure reviewer", scopes: ["procedure", "client"] });
    expect(updated.status).toBe(200);
    expect(((await updated.json()) as RoleResponseBody).role).toMatchObject({ id: role.id, name: "Procedure reviewer", scopes: ["procedure", "client"] });
    expect((await request(db, cookie, `/api/roles/${role.id}`, "DELETE")).status).toBe(204);
    expect((await request(db, cookie, `/api/roles/${role.id}`, "DELETE")).status).toBe(204);
    const remainingRoles = (await (await request(db, cookie, "/api/roles", "GET")).json()) as RoleListBody;
    expect(remainingRoles.roles).not.toContainEqual(expect.objectContaining({ id: role.id }));
  });

  it.each([
    [{ name: "x", scopes: ["unknown"] }, "invalid_scope", 400],
    [{ name: "", scopes: [] }, "invalid_role_name", 400],
    [{ name: "Owner", scopes: [] }, "reserved_role_name", 409],
    [{ name: "SuperAdmin", scopes: [] }, "reserved_role_name", 409],
  ])("rejects invalid role input", async (body, error, status) => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const response = await request(db, cookie, "/api/roles", "POST", body);
    expect(response.status).toBe(status);
    await expect(response.json()).resolves.toEqual({ error });
  });

  it("rejects duplicate names, malformed bodies, and cross-tenant updates", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const otherCookie = await login(db, "other@example.com");
    const created = await request(db, ownerCookie, "/api/roles", "POST", { name: "Shared", scopes: ["user-and-role"] });
    const role = ((await created.json()) as RoleResponseBody).role;
    expect((await request(db, ownerCookie, "/api/roles", "POST", { name: "Shared", scopes: [] })).status).toBe(409);
    const invalid = await app.request(
      "/api/roles",
      { method: "POST", headers: { cookie: ownerCookie, "content-type": "text/plain" }, body: "not json" },
      env(db),
    );
    expect(invalid.status).toBe(400);
    await expect(invalid.json()).resolves.toEqual({ error: "invalid_body" });
    const crossUpdate = await request(db, ownerCookie, `/api/roles/${role.id}`, "PUT", { name: "Changed", scopes: [] });
    expect(crossUpdate.status).toBe(200);
    const otherRole = await request(db, otherCookie, "/api/roles", "POST", { name: "Other", scopes: [] });
    const otherId = ((await otherRole.json()) as RoleResponseBody).role.id;
    expect((await request(db, ownerCookie, `/api/roles/${otherId}`, "PUT", { name: "Nope", scopes: [] })).status).toBe(404);
    expect((await request(db, ownerCookie, `/api/roles/${otherId}`, "DELETE")).status).toBe(204);
    const otherRoles = (await (await request(db, otherCookie, "/api/roles", "GET")).json()) as RoleListBody;
    expect(otherRoles.roles).toContainEqual(expect.objectContaining({ id: otherId, name: "Other" }));
  });

  it("collapses duplicate scopes when creating a role", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const response = await request(db, cookie, "/api/roles", "POST", { name: "Repeated procedure", scopes: ["procedure", "procedure"] });
    expect(response.status).toBe(201);
    expect(((await response.json()) as RoleResponseBody).role.scopes).toEqual(["procedure"]);
    const listed = (await (await request(db, cookie, "/api/roles", "GET")).json()) as RoleListBody;
    expect(listed.roles.filter(({ name }) => name === "Repeated procedure")).toEqual([
      expect.objectContaining({ name: "Repeated procedure", scopes: ["procedure"] }),
    ]);
  });

  it("collapses duplicate scopes when updating a role", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    const created = await request(db, cookie, "/api/roles", "POST", { name: "Updatable", scopes: ["procedure"] });
    const roleId = ((await created.json()) as RoleResponseBody).role.id;
    const updated = await request(db, cookie, `/api/roles/${roleId}`, "PUT", { name: "Updatable", scopes: ["procedure", "procedure"] });
    expect(updated.status).toBe(200);
    expect(((await updated.json()) as RoleResponseBody).role.scopes).toEqual(["procedure"]);
  });

  it("lists users without password hashes and replaces role and client assignments", async () => {
    const { db, database, passwordHash } = await seed();
    database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("member-a", "tenant-a", "member@example.com", passwordHash, null, "2026-12-27T00:00:00.000Z");
    const cookie = await login(db, "owner@example.com");
    const roleResponse = await request(db, cookie, "/api/roles", "POST", { name: "Operator", scopes: ["procedure"] });
    const roleId = ((await roleResponse.json()) as RoleResponseBody).role.id;
    expect((await request(db, cookie, "/api/users/member-a/roles", "PUT", { roleIds: [roleId, roleId] })).status).toBe(200);
    await expect((await request(db, cookie, "/api/users/member-a/roles", "PUT", { roleIds: [roleId] })).json()).resolves.toEqual({ roleIds: [roleId] });
    await expect((await request(db, cookie, "/api/users/member-a/clients", "PUT", { clientIds: ["client-a"] })).json()).resolves.toEqual({
      clientIds: ["client-a"],
    });
    const userList = ((await (await request(db, cookie, "/api/users", "GET")).json()) as UserListBody).users;
    expect(userList).toContainEqual({ id: "member-a", email: "member@example.com", fixedRole: null, roleIds: [roleId], clientIds: ["client-a"] });
    expect(JSON.stringify(userList)).not.toContain("password_hash");
    expect((await request(db, cookie, "/api/users/member-a/roles", "PUT", { roleIds: ["missing"] })).status).toBe(400);
    expect((await request(db, cookie, "/api/users/unknown/roles", "PUT", { roleIds: [] })).status).toBe(404);
    expect((await request(db, cookie, "/api/users/member-a/clients", "PUT", { clientIds: ["client-b"] })).status).toBe(400);
  });
});
