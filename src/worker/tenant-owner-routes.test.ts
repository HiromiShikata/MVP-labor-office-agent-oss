import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { beforeAll, describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type Sqlite = {
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { get(...values: unknown[]): unknown; all(...values: unknown[]): unknown[]; run(...values: unknown[]): unknown };
};

const now = "2026-12-27T00:00:00.000Z";
let env: never;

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
      async all() {
        return { results: database.prepare(sql).all(...values) };
      },
      async run() {
        return database.prepare(sql).run(...values);
      },
    };
    return statement;
  },
  async batch(statements: Array<{ run(): Promise<unknown> }>) {
    for (const statement of statements) await statement.run();
    return [];
  },
});

const login = async (email: string, password = "password") => {
  const response = await app.fetch(
    new Request("http://localhost/api/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email, password }),
    }),
    env,
  );
  expect(response.status).toBe(200);
  return response.headers.get("set-cookie")?.split(";", 1)[0] ?? "";
};

const request = (cookie: string, path: string, method: string, body?: unknown) =>
  app.fetch(
    new Request(`http://localhost${path}`, {
      method,
      headers: { cookie, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
    env,
  );

const putOwner = (cookie: string, tenantId: string, ownerName: string, ownerEmail: string) =>
  request(cookie, `/api/tenants/${tenantId}/owner`, "PUT", { ownerName, ownerEmail });

let admin = "";
let ownerB = "";
let plainB = "";

beforeAll(async () => {
  Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
  const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => Sqlite };
  const database = new DatabaseSync(":memory:");
  const { image, passwordHash } = migratedTemplate();
  database.deserialize(image);
  env = { DB: makeD1(database), TENANT_AUTH_ENABLED: "true", WEB_SCREENS_ENABLED: "true", CREDENTIAL_ATTEMPT_LIMIT: "disabled" } as never;
  const run = (sql: string, ...values: unknown[]) => database.prepare(sql).run(...values);
  for (const tenant of ["tenant-a", "tenant-b", "tenant-c"]) run("INSERT INTO tenants(id,name,created_at) VALUES (?,?,?)", tenant, tenant, now);
  for (const [id, tenant, role] of [
    ["admin", null, "SuperAdmin"],
    ["owner-a", "tenant-a", "Owner"],
    ["owner-b", "tenant-b", "Owner"],
    ["plain-b", "tenant-b", null],
    ["contact-b", "tenant-b", null],
    ["owner-c", "tenant-c", "Owner"],
    ["member-c", "tenant-c", null],
  ])
    run("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)", id, tenant, `${id}@example.com`, passwordHash, role, now);
  run(
    "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?)",
    "client-b",
    "Client B",
    "p",
    "m",
    "i",
    "e",
    now,
    "tenant-b",
  );
  run(
    "INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)",
    "org-client-b",
    "tenant-b",
    "client",
    null,
    "client-b",
    now,
    now,
  );
  run("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)", "contact-b", "org-client-b");
  admin = await login("admin@example.com");
  ownerB = await login("owner-b@example.com");
  plainB = await login("plain-b@example.com");
});

describe("tenant owner routes", () => {
  it("creates a tenant with an owner name and lists it", async () => {
    const created = await request(admin, "/api/tenants", "POST", {
      name: "Named Tenant",
      ownerName: "Named Owner",
      ownerEmail: "named-owner@example.com",
    });
    expect(created.status).toBe(201);
    const list = await request(admin, "/api/tenants", "GET");
    expect(list.status).toBe(200);
    const body = (await list.json()) as { tenants: unknown[] };
    expect(body.tenants).toContainEqual(expect.objectContaining({ name: "Named Tenant", ownerName: "Named Owner", ownerEmail: "named-owner@example.com" }));
  });

  it("creates a new Owner account for an unused email", async () => {
    const response = await putOwner(admin, "tenant-a", "New Owner", "new-owner@example.com");
    expect(response.status).toBe(200);
    const body = (await response.json()) as { tenant: unknown; initialPassword: string };
    expect(body).toMatchObject({
      tenant: { ownerName: "New Owner", ownerEmail: "new-owner@example.com" },
      initialPassword: expect.any(String),
    });
    const newOwner = await login("new-owner@example.com", body.initialPassword);
    expect((await request(newOwner, "/api/tenant/settings", "GET")).status).toBe(200);
    const previousOwner = await login("owner-a@example.com");
    expect((await request(previousOwner, "/api/tenant/settings", "GET")).status).toBe(403);
  });

  it("promotes an existing user of the tenant and renames on repeat", async () => {
    const promoted = await putOwner(admin, "tenant-c", "Member Owner", "member-c@example.com");
    expect(promoted.status).toBe(200);
    expect(await promoted.json()).toMatchObject({
      tenant: { ownerName: "Member Owner", ownerEmail: "member-c@example.com" },
      initialPassword: null,
    });
    const renamed = await putOwner(admin, "tenant-c", "Renamed Owner", "member-c@example.com");
    expect(renamed.status).toBe(200);
    expect(await renamed.json()).toMatchObject({ tenant: { ownerName: "Renamed Owner", ownerEmail: "member-c@example.com" } });
    const member = await login("member-c@example.com");
    expect((await request(member, "/api/tenant/settings", "GET")).status).toBe(200);
    const previousOwner = await login("owner-c@example.com");
    expect((await request(previousOwner, "/api/tenant/settings", "GET")).status).toBe(403);
  });

  it("refuses an Owner and a plain user", async () => {
    expect((await putOwner(ownerB, "tenant-b", "X", "x@example.com")).status).toBe(403);
    expect((await putOwner(plainB, "tenant-b", "X", "x@example.com")).status).toBe(403);
  });

  it.each([
    ["owner-c@example.com", "owner_email_taken"],
    ["admin@example.com", "owner_email_taken"],
    ["contact-b@example.com", "owner_is_client_contact"],
  ])("refuses %s with %s", async (email, error) => {
    const response = await putOwner(admin, "tenant-b", "X", email);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
  });

  it("refuses an empty owner name and an unknown tenant", async () => {
    expect((await putOwner(admin, "tenant-b", "", "x@example.com")).status).toBe(400);
    expect((await putOwner(admin, "tenant-missing", "X", "x@example.com")).status).toBe(404);
  });
});
