import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { request, seed } from "./role-permission-matrix.helpers";

const session = (name: string) => `__Host-session=matrix-${name}`;
const sessionExpiresAt = () => new Date(Date.now() + 86_400_000).toISOString();
const rows = (database: { prepare(sql: string): { all(...values: unknown[]): unknown[] } }, sql: string, ...values: unknown[]) =>
  database.prepare(sql).all(...values);
const error = async (response: Response, status: number, code: string) => {
  expect(response.status).toBe(status);
  await expect(response.json()).resolves.toEqual({ error: code });
};

describe("role operation scope contract gaps", { timeout: 120000 }, () => {
  it.each([
    { path: "/api/clients", body: { name: "Client", prefecture: "千葉県", municipality: "千葉市", industry: "業種", employeeBand: "1-10" } },
    { path: "/api/procedures/procedure-1/answer", body: { answers: {} } },
  ])("requires a session and a permission for mutating $path", async ({ path, body }) => {
    const fixture = await seed();
    await error(await request(fixture.db, "", path, "POST", body), 401, "unauthorized");
    await error(await request(fixture.db, session("No role"), path, "POST", body), 403, "forbidden");
  });

  it.each(["/api/users/target-hidden/organizations", "/api/users/target-hidden/organization-views"])(
    "refuses an invisible target for %s and preserves rows",
    async (path) => {
      const fixture = await seed();
      const before = rows(fixture.database, "SELECT * FROM organization_memberships WHERE user_id=?", "target-hidden");
      const beforeViews = rows(fixture.database, "SELECT * FROM organization_view_grants WHERE user_id=?", "target-hidden");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-a"] });
      await error(response, 403, "forbidden");
      expect(rows(fixture.database, "SELECT * FROM organization_memberships WHERE user_id=?", "target-hidden")).toEqual(before);
      expect(rows(fixture.database, "SELECT * FROM organization_view_grants WHERE user_id=?", "target-hidden")).toEqual(beforeViews);
    },
  );

  it.each(["/api/users/target-view/organizations", "/api/users/target-view/organization-views"])(
    "allows a viewable caller to grant a viewable organization without membership for %s",
    async (path) => {
      const fixture = await seed();
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-a"] });
      expect(response.status).toBe(200);
      await expect(response.json()).resolves.toEqual({ organizationIds: ["department-a"] });
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      expect(rows(fixture.database, `SELECT organization_id FROM ${table} WHERE user_id=? ORDER BY organization_id`, "target-view")).toEqual([
        { organization_id: "department-a" },
      ]);
    },
  );

  it.each(["/api/users/target-view/organizations", "/api/users/target-view/organization-views"])(
    "refuses a caller member without a view grant for %s",
    async (path) => {
      const fixture = await seed();
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run("department-member-only", "tenant-a", "department", "Department member only", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("user-manage-v", "department-member-only");
      const before = rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-view");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-member-only"] });
      await error(response, 403, "organization_not_assigned");
      expect(rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-view")).toEqual(before);
    },
  );

  it.each(["/api/users/target-membership-only/organizations", "/api/users/target-membership-only/organization-views"])(
    "uses view grants, not caller membership, to decide target visibility for %s",
    async (path) => {
      const fixture = await seed();
      fixture.database
        .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
        .run("target-membership-only", "tenant-a", "target-membership-only@example.com", "", null, "2026-12-27T00:00:00.000Z");
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run("department-member-only", "tenant-a", "department", "Department member only", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
      fixture.database
        .prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?),(?,?)")
        .run("user-manage-v", "department-member-only", "target-membership-only", "department-member-only");
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      const before = rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-membership-only");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-member-only"] });
      await error(response, 403, "forbidden");
      expect(rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-membership-only")).toEqual(before);
    },
  );

  it.each(["/api/users/target-hidden/organizations", "/api/users/target-hidden/organization-views"])(
    "combines legacy organization scope with viewable user management for %s",
    async (path) => {
      const fixture = await seed();
      fixture.database
        .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
        .run("legacy-organization-mixed", "tenant-a", "Legacy organization mixed", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("legacy-organization-mixed", "organization");
      fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("user-manage-v", "legacy-organization-mixed");
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run("department-legacy-member", "tenant-a", "department", "Department legacy member", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("user-manage-v", "department-legacy-member");
      fixture.database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("target-hidden", "department-hidden");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-legacy-member"] });
      expect(response.status).toBe(200);
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      expect(rows(fixture.database, `SELECT organization_id FROM ${table} WHERE user_id=? ORDER BY organization_id`, "target-hidden")).toEqual([
        { organization_id: "department-hidden" },
        { organization_id: "department-legacy-member" },
      ]);
    },
  );

  it.each(["/api/users/target-hidden/organizations", "/api/users/target-hidden/organization-views"])(
    "keeps user-and-role-only membership changes on %s",
    async (path) => {
      const fixture = await seed();
      fixture.database
        .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
        .run("legacy-user-and-role-only", "tenant-a", "Legacy user and role only", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("legacy-user-and-role-only", "user-and-role");
      fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("none-a", "legacy-user-and-role-only");
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run(
          "department-legacy-user-and-role",
          "tenant-a",
          "department",
          "Department legacy user and role",
          null,
          "2026-12-27T00:00:00.000Z",
          "2026-12-27T00:00:00.000Z",
        );
      fixture.database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("none-a", "department-legacy-user-and-role");
      if (path.endsWith("organization-views")) {
        fixture.database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("target-hidden", "department-hidden");
      }
      const response = await request(fixture.db, session("No role"), path, "PUT", { organizationIds: ["department-legacy-user-and-role"] });
      expect(response.status).toBe(200);
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      expect(rows(fixture.database, `SELECT organization_id FROM ${table} WHERE user_id=? ORDER BY organization_id`, "target-hidden")).toEqual([
        { organization_id: "department-hidden" },
        { organization_id: "department-legacy-user-and-role" },
      ]);
    },
  );

  it.each(["/api/users/target-hidden/organizations", "/api/users/target-hidden/organization-views"])(
    "unions user-and-role with viewable user management for %s",
    async (path) => {
      const fixture = await seed();
      fixture.database
        .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
        .run("legacy-user-and-role-mixed", "tenant-a", "Legacy user and role mixed", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?)").run("legacy-user-and-role-mixed", "user-and-role");
      fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("user-manage-v", "legacy-user-and-role-mixed");
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run(
          "department-legacy-user-and-role",
          "tenant-a",
          "department",
          "Department legacy user and role",
          null,
          "2026-12-27T00:00:00.000Z",
          "2026-12-27T00:00:00.000Z",
        );
      fixture.database
        .prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)")
        .run("user-manage-v", "department-legacy-user-and-role");
      if (path.endsWith("organization-views")) {
        fixture.database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("target-hidden", "department-hidden");
      }
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-legacy-user-and-role"] });
      expect(response.status).toBe(200);
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      expect(rows(fixture.database, `SELECT organization_id FROM ${table} WHERE user_id=? ORDER BY organization_id`, "target-hidden")).toEqual([
        { organization_id: "department-hidden" },
        { organization_id: "department-legacy-user-and-role" },
      ]);
    },
  );

  it.each(["/api/users/target-view/organizations", "/api/users/target-view/organization-views"])(
    "preserves an entry outside the caller view for %s",
    async (path) => {
      const fixture = await seed();
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      fixture.database
        .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
        .run("department-member-only", "tenant-a", "department", "Department member only", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
      fixture.database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("user-manage-v", "department-member-only");
      fixture.database.prepare(`INSERT INTO ${table}(user_id,organization_id) VALUES (?,?)`).run("target-view", "department-member-only");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-a"] });
      expect(response.status).toBe(200);
      expect(rows(fixture.database, `SELECT organization_id FROM ${table} WHERE user_id=? ORDER BY organization_id`, "target-view")).toEqual([
        { organization_id: "department-a" },
        { organization_id: "department-member-only" },
      ]);
    },
  );

  it.each(["/api/users/target-view/organizations", "/api/users/target-view/organization-views"])(
    "refuses an organization outside the caller's view for %s",
    async (path) => {
      const fixture = await seed();
      const table = path.endsWith("organizations") ? "organization_memberships" : "organization_view_grants";
      const before = rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-view");
      const response = await request(fixture.db, session("user-manage V"), path, "PUT", { organizationIds: ["department-hidden"] });
      await error(response, 403, "organization_not_assigned");
      expect(rows(fixture.database, `SELECT * FROM ${table} WHERE user_id=?`, "target-view")).toEqual(before);
    },
  );

  it.each(["/api/users/staff-b/organizations", "/api/users/staff-b/organization-views"])("refuses a cross-tenant target for %s", async (path) => {
    const fixture = await seed();
    await error(await request(fixture.db, session("user-manage T"), path, "PUT", { organizationIds: ["department-a"] }), 400, "user_not_found");
  });

  it("keeps tenant-wide user management broad but tenant-bound", async () => {
    const fixture = await seed();
    const response = await request(fixture.db, session("user-manage T"), "/api/users/target-hidden/organizations", "PUT", {
      organizationIds: ["department-hidden"],
    });
    expect(response.status).toBe(200);
    expect(rows(fixture.database, "SELECT organization_id FROM organization_memberships WHERE user_id=?", "target-hidden")).toEqual([
      { organization_id: "department-hidden" },
    ]);
  });

  it("keeps Owner and legacy organization and user-and-role scopes on their current routes", async () => {
    const fixture = await seed();
    fixture.database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
      .run("legacy-role", "tenant-a", "Legacy", "2026-12-27T00:00:00.000Z");
    fixture.database.prepare("INSERT INTO role_scopes(role_id,scope) VALUES (?,?),(?,?)").run("legacy-role", "organization", "legacy-role", "user-and-role");
    fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("none-a", "legacy-role");
    fixture.database.prepare("INSERT INTO organization_memberships(user_id,organization_id) VALUES (?,?)").run("none-a", "department-a");
    const owner = session("Owner A");
    expect((await request(fixture.db, owner, "/api/users/staff-a/organizations", "PUT", { organizationIds: ["department-a"] })).status).toBe(200);
    expect((await request(fixture.db, owner, "/api/users/staff-a/organization-views", "PUT", { organizationIds: ["department-a"] })).status).toBe(200);
    expect((await request(fixture.db, owner, "/api/users/staff-a/roles", "PUT", { roleIds: [] })).status).toBe(200);
    expect((await request(fixture.db, session("No role"), "/api/users/target-view/organizations", "PUT", { organizationIds: ["department-a"] })).status).toBe(
      200,
    );
    expect(
      (await request(fixture.db, session("No role"), "/api/users/target-view/organization-views", "PUT", { organizationIds: ["department-a"] })).status,
    ).toBe(200);
    expect((await request(fixture.db, session("No role"), "/api/users/target-view/roles", "PUT", { roleIds: [] })).status).toBe(200);
  });

  it("does not let tenant user-manage bypass a viewable role-manage target restriction", async () => {
    const fixture = await seed();
    fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("role-manage-v", "user-manage-tenant");
    const response = await request(fixture.db, session("role-manage V"), "/api/users/target-hidden/roles", "PUT", { roleIds: [] });
    await error(response, 403, "forbidden");
  });

  it("covers viewable holders on inside consultation, procedure, candidate, consent, event, grant, and organization routes", async () => {
    const fixture = await seed();
    for (const [path, key, ids, cookie] of [
      ["/api/consultations", "consultations", ["consultation-tenant-a"], session("consultation-view V")],
      ["/api/procedures", "procedures", ["procedure-tenant-a"], session("procedure-draft-edit V")],
      ["/api/grant-candidates", "candidates", ["candidate-tenant-a"], session("subsidy-candidate-view-update V")],
    ] as const) {
      const response = await request(fixture.db, cookie, path, "GET");
      expect(response.status).toBe(200);
      expect(((await response.json()) as Record<string, Array<{ id: string }>>)[key].map((item) => item.id)).toEqual(ids);
    }
    expect((await request(fixture.db, session("client-and-employee-register V"), "/api/consents?clientId=client-a", "GET")).status).toBe(200);
    expect(
      (
        await request(fixture.db, session("client-and-employee-register V"), "/api/employee-events", "POST", {
          clientId: "client-a",
          kind: "join",
          employee: { name: "Fictitious Employee", hiredOn: "2026-12-01", birthDate: "1990-01-01", monthlyRemuneration: 300000 },
        })
      ).status,
    ).toBe(200);
    expect(
      (await request(fixture.db, session("subsidy-candidate-view-update V"), "/api/grant-candidates/generate", "POST", { clientId: "client-a" })).status,
    ).toBe(200);
    expect((await request(fixture.db, session("organization-manage V"), "/api/organizations/department-a", "GET")).status).toBe(200);
  });

  it("keeps a viewable holder in another tenant isolated", async () => {
    const fixture = await seed();
    const hash = createHash("sha256").update("matrix-view-b").digest("hex");
    fixture.database
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
      .run("department-b", "tenant-b", "department", "Department B", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
    fixture.database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
      .run("view-b-role", "tenant-b", "View B", "2026-12-27T00:00:00.000Z");
    fixture.database
      .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)")
      .run("view-b-role", "organization-manage", "viewable-organizations");
    fixture.database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("view-b", "tenant-b", "view-b@example.com", "", null, "2026-12-27T00:00:00.000Z");
    fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("view-b", "view-b-role");
    fixture.database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("view-b", "department-b");
    fixture.database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run(hash, "view-b", "2026-12-27T00:00:00.000Z", sessionExpiresAt());
    const response = await request(fixture.db, "__Host-session=matrix-view-b", "/api/organizations/department-b", "GET");
    expect(response.status).toBe(200);
    await error(await request(fixture.db, "__Host-session=matrix-view-b", "/api/organizations/department-a", "GET"), 404, "not_found");
  });

  it("keeps users, affiliations, views, clients, and imports tenant-bound for a user-manage holder", async () => {
    const fixture = await seed();
    const digest = createHash("sha256").update("matrix-user-manage-b").digest("hex");
    fixture.database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
      .run("user-manage-b-role", "tenant-b", "Users B", "2026-12-27T00:00:00.000Z");
    fixture.database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run("user-manage-b-role", "user-manage", "tenant");
    fixture.database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("user-manage-b", "tenant-b", "user-manage-b@example.com", "", null, "2026-12-27T00:00:00.000Z");
    fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("user-manage-b", "user-manage-b-role");
    fixture.database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run(digest, "user-manage-b", "2026-12-27T00:00:00.000Z", sessionExpiresAt());
    const cookie = "__Host-session=matrix-user-manage-b";
    const listed = (await (await request(fixture.db, cookie, "/api/users", "GET")).json()) as { users: Array<{ id: string }> };
    expect(listed.users.every((user) => user.id !== "owner-a" && user.id !== "target-view")).toBe(true);
    await error(await request(fixture.db, cookie, "/api/users/target-view/organizations", "PUT", { organizationIds: [] }), 400, "user_not_found");
    await error(await request(fixture.db, cookie, "/api/users/target-view/organization-views", "PUT", { organizationIds: [] }), 400, "user_not_found");
    await error(await request(fixture.db, cookie, "/api/users/target-view/clients", "PUT", { clientIds: [] }), 404, "user_not_found");
    const userImport = await request(fixture.db, cookie, "/api/users/import", "POST", {
      csv: "name,email,role,organization\nFictitious B,user-b-import@example.com,,",
      confirm: true,
    });
    expect(userImport.status, await userImport.clone().text()).toBe(200);
    expect(rows(fixture.database, "SELECT tenant_id FROM users WHERE email=?", "user-b-import@example.com")).toEqual([{ tenant_id: "tenant-b" }]);
    const organizationImport = await request(fixture.db, cookie, "/api/organizations/import", "POST", {
      csv: "kind,name\ndepartment,Fictitious B",
      confirm: true,
    });
    await error(organizationImport, 403, "forbidden");
    expect(rows(fixture.database, "SELECT tenant_id FROM organizations WHERE name=?", "Fictitious B")).toEqual([]);
    const clientImport = await request(fixture.db, cookie, "/api/clients/import", "POST", {
      csv: "name,prefecture,municipality,industry,employee_band\nFictitious B,p,m,i,e",
      confirm: true,
    });
    await error(clientImport, 403, "forbidden");
    expect(rows(fixture.database, "SELECT tenant_id FROM clients WHERE name=?", "Fictitious B")).toEqual([]);
  });

  it("refuses procedure get, employee events, and grant generation across tenants", async () => {
    const fixture = await seed();
    const digest = createHash("sha256").update("matrix-cross-tenant-worker").digest("hex");
    fixture.database
      .prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)")
      .run("worker-b-role", "tenant-b", "Worker B", "2026-12-27T00:00:00.000Z");
    fixture.database
      .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?),(?,?,?),(?,?,?)")
      .run(
        "worker-b-role",
        "procedure-draft-edit",
        "tenant",
        "worker-b-role",
        "client-and-employee-register",
        "tenant",
        "worker-b-role",
        "subsidy-candidate-view-update",
        "tenant",
      );
    fixture.database
      .prepare("INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?)")
      .run("worker-b", "tenant-b", "worker-b@example.com", "", null, "2026-12-27T00:00:00.000Z");
    fixture.database.prepare("INSERT INTO user_roles(user_id,role_id) VALUES (?,?)").run("worker-b", "worker-b-role");
    fixture.database
      .prepare("INSERT INTO user_sessions(token_digest,user_id,created_at,expires_at) VALUES (?,?,?,?)")
      .run(digest, "worker-b", "2026-12-27T00:00:00.000Z", sessionExpiresAt());
    const cookie = "__Host-session=matrix-cross-tenant-worker";
    await error(await request(fixture.db, cookie, "/api/procedures/procedure-tenant-a?clientId=client-a", "GET"), 403, "forbidden");
    await error(
      await request(fixture.db, cookie, "/api/employee-events", "POST", {
        clientId: "client-a",
        kind: "join",
        employee: { name: "Fictitious B", hiredOn: "2026-12-01", birthDate: "1990-01-01", monthlyRemuneration: 300000 },
      }),
      403,
      "forbidden",
    );
    await error(await request(fixture.db, cookie, "/api/grant-candidates/generate", "POST", { clientId: "client-a" }), 403, "forbidden");
  });
});
