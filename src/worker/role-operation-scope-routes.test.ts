import { webcrypto } from "node:crypto";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedTemplate } from "../migrated-database-template";
import app from "./index";

type SqliteDatabase = {
  prepare(sql: string): { all(...values: unknown[]): unknown[]; get(...values: unknown[]): unknown; run(...values: unknown[]): unknown };
  deserialize(image: Uint8Array): void;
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
type RoleOperationCase = {
  operation: string;
  path: string;
  method: string;
  allowedStatus: number;
  deniedStatus?: number;
  crossTenantDeniedStatus?: number;
  body?: unknown;
  route: boolean;
  nonViewablePath?: string;
  nonViewableBody?: unknown;
  crossTenantPath?: string;
  crossTenantBody?: unknown;
};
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
const seededConsultationId = "consultation-tenant-a";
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
      "INSERT INTO users(id,tenant_id,email,password_hash,role,created_at) VALUES (?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?),(?,?,?,?,?,?)",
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
      "staff-b",
      "tenant-b",
      "other@example.com",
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
      "target-hidden",
      "tenant-a",
      "target-hidden@example.com",
      passwordHash,
      null,
      now,
      "owner-b",
      "tenant-b",
      "owner-b@example.com",
      passwordHash,
      "Owner",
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
    .prepare(
      "INSERT INTO clients(id,name,prefecture,municipality,industry,employee_band,created_at,tenant_id) VALUES (?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?),(?,?,?,?,?,?,?,?)",
    )
    .run(
      "client-a",
      "Client A",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-b",
      "Client B",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-a",
      "client-c",
      "Client C",
      "p",
      "m",
      "i",
      "e",
      now,
      "tenant-b",
    );
  database
    .prepare("INSERT INTO consultations(id,client_id,subject,status,created_at,updated_at,disposition,reasons_json) VALUES (?,?,?,?,?,?,?,?)")
    .run(seededConsultationId, "client-a", "Question", "needs_review", now, now, "answer", "[]");
  database
    .prepare("INSERT INTO consents(client_id,notice_version,consented_by,consented_at) VALUES (?,?,?,?),(?,?,?,?)")
    .run("client-a", "v3", "target-view", now, "client-b", "v3", "target-hidden", now);
  database
    .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
    .run("org-cross", "tenant-b", "department", "Cross", null, now, now);
  return { database, db: createD1Database(database) };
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

const createClientOrganizations = async (db: D1LikeDatabase, ownerCookie: string) => {
  const clientA = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "client", clientId: "client-a" });
  const clientB = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "client", clientId: "client-b" });
  expect(clientA.status).toBe(201);
  expect(clientB.status).toBe(201);
  const clientAOrganizationId = ((await clientA.json()) as { organization: { id: string } }).organization.id;
  const clientCOrganizationId = ((await clientB.json()) as { organization: { id: string } }).organization.id;
  const officeDepartment = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "department", name: "Office department" });
  expect(officeDepartment.status).toBe(201);
  const officeDepartmentId = ((await officeDepartment.json()) as { organization: { id: string } }).organization.id;
  const viewGrant = await request(db, ownerCookie, "/api/users/view-a/organization-views", "PUT", {
    organizationIds: [clientAOrganizationId, officeDepartmentId],
  });
  const targetViewMembership = await request(db, ownerCookie, "/api/users/target-view/organizations", "PUT", { organizationIds: [clientAOrganizationId] });
  const targetHiddenMembership = await request(db, ownerCookie, "/api/users/target-hidden/organizations", "PUT", { organizationIds: [clientCOrganizationId] });
  const viewMembership = await request(db, ownerCookie, "/api/users/view-a/organizations", "PUT", { organizationIds: [officeDepartmentId] });
  expect(viewGrant.status).toBe(200);
  expect(targetViewMembership.status).toBe(200);
  expect(targetHiddenMembership.status).toBe(200);
  expect(viewMembership.status).toBe(200);
  return { clientAOrganizationId, clientCOrganizationId };
};

describe("role operation scope routes", { timeout: 120000 }, () => {
  it("applies the four-actor inspection matrix for routed operations", async () => {
    const cases: RoleOperationCase[] = [
      {
        operation: "consultation-view",
        path: "/api/consultations?clientId=client-a",
        nonViewablePath: "/api/consultations?clientId=client-b",
        crossTenantPath: "/api/consultations?clientId=client-a",
        method: "GET",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        route: true,
      },
      {
        operation: "answer-draft-edit",
        path: "/api/consultations",
        nonViewablePath: "/api/consultations",
        nonViewableBody: { clientId: "client-b", subject: "Subject", body: "Body" },
        crossTenantPath: "/api/consultations",
        crossTenantBody: { clientId: "client-a", subject: "Subject", body: "Body" },
        method: "POST",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        body: { clientId: "client-a", subject: "Subject", body: "Body" },
        route: true,
      },
      {
        operation: "answer-approve-reply",
        path: `/api/consultations/${seededConsultationId}/approve?clientId=client-a`,
        nonViewablePath: `/api/consultations/${seededConsultationId}/approve?clientId=client-b`,
        crossTenantPath: `/api/consultations/${seededConsultationId}/approve?clientId=client-a`,
        method: "POST",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        route: true,
      },
      {
        operation: "procedure-draft-edit",
        path: "/api/procedures?clientId=client-a",
        nonViewablePath: "/api/procedures?clientId=client-b",
        crossTenantPath: "/api/procedures?clientId=client-a",
        method: "GET",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        route: true,
      },
      {
        operation: "procedure-approve",
        path: "/api/procedures/bulk-approve?clientId=client-a",
        nonViewablePath: "/api/procedures/bulk-approve?clientId=client-b",
        crossTenantPath: "/api/procedures/bulk-approve?clientId=client-a",
        method: "POST",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        body: { procedureCaseIds: ["procedure-a"] },
        route: true,
      },
      {
        operation: "client-and-employee-register",
        path: "/api/consents",
        nonViewablePath: "/api/consents",
        nonViewableBody: { clientId: "client-b", noticeVersion: "v3", consentedBy: "target-view" },
        crossTenantPath: "/api/consents",
        crossTenantBody: { clientId: "client-a", noticeVersion: "v3", consentedBy: "target-view" },
        method: "POST",
        allowedStatus: 201,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        body: { clientId: "client-a", noticeVersion: "v3", consentedBy: "target-view" },
        route: true,
      },
      {
        operation: "subsidy-candidate-view-update",
        path: "/api/grant-candidates?clientId=client-a",
        nonViewablePath: "/api/grant-candidates?clientId=client-b",
        crossTenantPath: "/api/grant-candidates?clientId=client-a",
        method: "GET",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 403,
        route: true,
      },
      {
        operation: "user-manage",
        path: "/api/users",
        method: "GET",
        allowedStatus: 200,
        route: true,
      },
      {
        operation: "organization-manage",
        path: "",
        nonViewablePath: "",
        method: "PUT",
        allowedStatus: 200,
        deniedStatus: 403,
        crossTenantDeniedStatus: 404,
        body: { name: "Department A Updated" },
        route: true,
      },
      {
        operation: "role-manage",
        path: "",
        method: "PUT",
        allowedStatus: 200,
        deniedStatus: 404,
        crossTenantDeniedStatus: 404,
        body: { name: "Role Manage Updated", scopes: [], operations: [{ operation: "role-manage", visibility: "tenant" }] },
        crossTenantBody: { name: "Role Manage Updated", scopes: [], operations: [{ operation: "role-manage", visibility: "tenant" }] },
        route: true,
      },
    ];
    for (const {
      operation,
      path,
      method,
      allowedStatus,
      deniedStatus,
      crossTenantDeniedStatus,
      body,
      route,
      nonViewablePath,
      nonViewableBody,
      crossTenantPath,
      crossTenantBody,
    } of cases) {
      const { db } = await seed();
      const ownerCookie = await login(db, "owner@example.com");
      const organizations = await createClientOrganizations(db, ownerCookie);
      let organizationId = organizations.clientAOrganizationId;
      let deniedPath = nonViewablePath ?? path;
      if (operation === "organization-manage") {
        const departmentResponse = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "department", name: "Department A" });
        expect(departmentResponse.status, operation).toBe(201);
        organizationId = ((await departmentResponse.json()) as { organization: { id: string } }).organization.id;
        const hiddenDepartmentResponse = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "department", name: "Department B" });
        expect(hiddenDepartmentResponse.status, operation).toBe(201);
        const hiddenDepartmentId = ((await hiddenDepartmentResponse.json()) as { organization: { id: string } }).organization.id;
        deniedPath = `/api/organizations/${hiddenDepartmentId}`;
        expect((await request(db, ownerCookie, "/api/users/staff-a/organizations", "PUT", { organizationIds: [organizationId] })).status).toBe(200);
        expect((await request(db, ownerCookie, "/api/users/view-a/organizations", "PUT", { organizationIds: [organizationId] })).status).toBe(200);
        expect((await request(db, ownerCookie, "/api/users/view-a/organization-views", "PUT", { organizationIds: [organizationId] })).status).toBe(200);
      }
      const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
        name: `${operation}-tenant`,
        scopes: [],
        operations: [{ operation, visibility: "tenant" }],
      });
      expect(roleResponse.status, operation).toBe(201);
      const role = (await roleResponse.json()) as { role: { id: string } };
      const operationPath =
        operation === "organization-manage" ? `/api/organizations/${organizationId}` : operation === "role-manage" ? `/api/roles/${role.role.id}` : path;
      const tenantRole = await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [role.role.id] });
      expect(tenantRole.status, operation).toBe(200);
      const otherOwnerCookie = await login(db, "owner-b@example.com");
      const crossRoleResponse = await request(db, otherOwnerCookie, "/api/roles", "POST", {
        name: `${operation}-cross`,
        scopes: [],
        operations: [{ operation, visibility: "tenant" }],
      });
      const crossRole = (await crossRoleResponse.json()) as { role: { id: string } };
      const crossRoleAssignment = await request(db, otherOwnerCookie, "/api/users/staff-b/roles", "PUT", { roleIds: [crossRole.role.id] });
      expect(crossRoleAssignment.status, operation).toBe(200);
      const staffCookie = await login(db, "staff@example.com");
      const allowed = await request(db, staffCookie, operationPath, method, body);
      expect(allowed.status, `${operation} tenant actor`).toBe(allowedStatus);
      if (operation === "organization-manage") {
        expect((await request(db, staffCookie, "/api/users/staff-a/organizations", "PUT", { organizationIds: [organizationId] })).status).toBe(403);
        expect((await request(db, staffCookie, "/api/users/staff-a/organization-views", "PUT", { organizationIds: [organizationId] })).status).toBe(403);
      }
      if (route && operation !== "role-manage") {
        const viewRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
          name: `${operation}-viewable`,
          scopes: [],
          operations: [{ operation, visibility: "viewable-organizations" }],
        });
        const viewRole = (await viewRoleResponse.json()) as { role: { id: string } };
        const viewRoleAssignment = await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [viewRole.role.id] });
        expect(viewRoleAssignment.status, operation).toBe(200);
        const viewCookie = await login(db, "view@example.com");
        const viewAllowed = await request(db, viewCookie, operationPath, method, body);
        expect(viewAllowed.status, `${operation} viewable actor`).toBe(allowedStatus);
        if (operation === "user-manage") {
          const users = (await viewAllowed.json()) as { users: Array<{ id: string }> };
          expect(users.users.map((user) => user.id).sort(), `${operation} viewable users`).toEqual(["target-view", "view-a"].sort());
        } else {
          const denied = await request(db, viewCookie, deniedPath, method, nonViewableBody ?? body);
          expect(denied.status, `${operation} non-viewable resource`).toBe(deniedStatus);
        }
        if (operation === "user-manage") {
          const viewableWrite = await request(db, viewCookie, "/api/users/target-view/roles", "PUT", { roleIds: [] });
          const deniedWrite = await request(db, viewCookie, "/api/users/target-hidden/roles", "PUT", { roleIds: [] });
          expect(viewableWrite.status, "user-manage viewable role assignment").toBe(403);
          expect(deniedWrite.status, "user-manage non-viewable write").toBe(403);
        }
      }
      const otherCookie = await login(db, "other@example.com");
      const noneCookie = await login(db, "none@example.com");
      const noOperation = await request(db, noneCookie, operationPath, method, body);
      expect(noOperation.status, `${operation} actor without operation`).toBe(403);
      const crossTenantTarget =
        operation === "organization-manage"
          ? `/api/organizations/${organizations.clientAOrganizationId}`
          : operation === "role-manage"
            ? `/api/roles/${role.role.id}`
            : (crossTenantPath ?? operationPath);
      if (operation !== "user-manage") {
        const crossTenant = await request(db, otherCookie, crossTenantTarget, operation === "role-manage" ? "PUT" : method, crossTenantBody ?? body);
        if (operation === "role-manage") {
          expect(crossTenant.status, `${operation} cross-tenant resource`).toBe(404);
          await expect(crossTenant.json()).resolves.toEqual({ error: "role_not_found" });
        } else {
          expect(crossTenant.status, `${operation} cross-tenant resource`).toBe(crossTenantDeniedStatus);
        }
      }
    }
  }, 120000);

  it.each([
    {
      name: "lists a non-member department for tenant visibility",
      visibility: "tenant",
      path: "/api/organizations",
      method: "GET",
      expectedStatus: 200,
      expectDepartment: true,
    },
    {
      name: "finds a non-member department for tenant visibility",
      visibility: "tenant",
      path: "lookup",
      method: "GET",
      expectedStatus: 200,
      expectDepartment: true,
    },
    {
      name: "assigns membership for a non-member department for tenant visibility",
      visibility: "tenant",
      path: "membership",
      method: "PUT",
      expectedStatus: 200,
      expectDepartment: true,
    },
    {
      name: "assigns organization views for a non-member department for tenant visibility",
      visibility: "tenant",
      path: "organization-views",
      method: "PUT",
      expectedStatus: 200,
      expectDepartment: true,
    },
    {
      name: "does not find a non-member department for viewable-organizations visibility",
      visibility: "viewable-organizations",
      path: "lookup",
      method: "GET",
      expectedStatus: 404,
    },
    {
      name: "does not list a non-member department for viewable-organizations visibility",
      visibility: "viewable-organizations",
      path: "/api/organizations",
      method: "GET",
      expectedStatus: 200,
      expectDepartment: false,
    },
    {
      name: "denies membership assignment for a non-member department for viewable-organizations visibility",
      visibility: "viewable-organizations",
      path: "membership",
      method: "PUT",
      expectedStatus: 403,
    },
    {
      name: "denies tenant-wide lookup of a department in another tenant",
      visibility: "tenant",
      path: "cross-tenant-lookup",
      method: "GET",
      expectedStatus: 404,
    },
  ] as const)("$name", async ({ visibility, path, method, expectedStatus, expectDepartment }) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const departmentResponse = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "department", name: "Non-member Department" });
    expect(departmentResponse.status).toBe(201);
    const departmentId = ((await departmentResponse.json()) as { organization: { id: string } }).organization.id;
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `${path === "membership" || path === "organization-views" ? "User" : "Organization"} manage ${visibility}`,
      scopes: [],
      operations: [{ operation: path === "membership" || path === "organization-views" ? "user-manage" : "organization-manage", visibility }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const actorCookie = await login(db, "staff@example.com");
    const targetPath =
      path === "/api/organizations"
        ? path
        : path === "lookup"
          ? `/api/organizations/${departmentId}`
          : path === "membership"
            ? "/api/users/target-hidden/organizations"
            : path === "organization-views"
              ? "/api/users/target-hidden/organization-views"
              : path === "cross-tenant-lookup"
                ? "/api/organizations/org-cross"
                : "/api/users/target-hidden/organizations";
    const body = method === "PUT" ? { organizationIds: [path.startsWith("cross-tenant") ? "org-cross" : departmentId] } : undefined;
    const response = await request(db, actorCookie, targetPath, method, body);
    expect(response.status).toBe(expectedStatus);
    if (path === "/api/organizations") {
      const organizations = (await response.json()) as { organizations: Array<{ id: string }> };
      expect(organizations.organizations.some((organization) => organization.id === departmentId)).toBe(expectDepartment);
    }
  });

  it.each([
    { visibility: "viewable-organizations", actorEmail: "view@example.com", kind: "department", expectedStatus: 403, expectCreated: false },
    { visibility: "viewable-organizations", actorEmail: "view@example.com", kind: "client", expectedStatus: 403, expectCreated: false },
    { visibility: "tenant", actorEmail: "staff@example.com", kind: "department", expectedStatus: 201, expectCreated: true },
  ] as const)(
    "enforces organization creation scope for $visibility $kind organizations",
    async ({ visibility, actorEmail, kind, expectedStatus, expectCreated }) => {
      const { db } = await seed();
      const ownerCookie = await login(db, "owner@example.com");
      const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
        name: `${visibility} ${kind} creator`,
        scopes: [],
        operations: [{ operation: "organization-manage", visibility }],
      });
      expect(roleResponse.status).toBe(201);
      const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
      const actorUserId = actorEmail === "view@example.com" ? "view-a" : "staff-a";
      expect((await request(db, ownerCookie, `/api/users/${actorUserId}/roles`, "PUT", { roleIds: [roleId] })).status).toBe(200);
      const beforeResponse = await request(db, ownerCookie, "/api/organizations", "GET");
      expect(beforeResponse.status).toBe(200);
      const before = (await beforeResponse.json()) as { organizations: Array<{ id: string }> };
      const body = kind === "department" ? { kind, name: "New Department" } : { kind, clientId: "client-a" };
      const response = await request(db, await login(db, actorEmail), "/api/organizations", "POST", body);
      expect(response.status, await response.clone().text()).toBe(expectedStatus);
      const afterResponse = await request(db, ownerCookie, "/api/organizations", "GET");
      expect(afterResponse.status).toBe(200);
      const after = (await afterResponse.json()) as { organizations: Array<{ id: string }> };
      expect(after.organizations).toHaveLength(expectCreated ? before.organizations.length + 1 : before.organizations.length);
    },
  );

  it.each([
    {
      name: "denies audit events to a member with no scopes or operations",
      actorEmail: "none@example.com",
      path: "/api/audit-events",
      scopes: [],
      expectedStatus: 403,
    },
    {
      name: "allows audit events with the audit-log-view legacy scope",
      actorEmail: "staff@example.com",
      path: "/api/audit-events",
      scopes: ["audit-log-view"],
      expectedStatus: 200,
    },
    {
      name: "denies audit events with an unrelated procedure scope",
      actorEmail: "staff@example.com",
      path: "/api/audit-events",
      scopes: ["procedure"],
      expectedStatus: 403,
    },
    {
      name: "denies consents to a member with no scopes or operations",
      actorEmail: "none@example.com",
      path: "/api/consents?clientId=client-a",
      scopes: [],
      expectedStatus: 403,
    },
    {
      name: "allows consents with the client legacy scope",
      actorEmail: "staff@example.com",
      path: "/api/consents?clientId=client-a",
      scopes: ["client"],
      expectedStatus: 200,
    },
  ] as const)("$name", async ({ actorEmail, path, scopes, expectedStatus }) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    if (scopes.length > 0) {
      const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
        name: `${scopes[0]} legacy scope`,
        scopes,
        operations: [],
      });
      expect(roleResponse.status).toBe(201);
      const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
      expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
      if (path.startsWith("/api/consents")) {
        expect((await request(db, ownerCookie, "/api/users/staff-a/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
      }
    }
    const response = await request(db, await login(db, actorEmail), path, "GET");
    expect(response.status, `${path} for ${actorEmail}`).toBe(expectedStatus);
  });

  it.each([
    "answer-draft-edit",
    "answer-approve-reply",
    "procedure-approve",
    "client-and-employee-register",
    "evidence-register",
    "ai-usage-record-view",
    "data-upload",
  ] as const)("stores and returns %s without a main route", async (operation) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const response = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `${operation}-storage`,
      scopes: [],
      operations: [{ operation, visibility: "tenant" }],
    });
    expect(response.status).toBe(201);
    const role = (await response.json()) as { role: { id: string; operations: Array<{ operation: string; visibility: string }> } };
    expect(role.role.operations).toEqual([{ operation, visibility: "tenant" }]);
    const listed = await request(db, ownerCookie, "/api/roles", "GET");
    expect(listed.status).toBe(200);
    const roles = (await listed.json()) as { roles: Array<{ id: string; operations: Array<{ operation: string; visibility: string }> }> };
    expect(roles.roles.find((item) => item.id === role.role.id)?.operations).toEqual([{ operation, visibility: "tenant" }]);
  });

  it("rejects invalid operation visibility and operation grants that the actor cannot delegate", async () => {
    const { db } = await seed();
    const cookie = await login(db, "owner@example.com");
    for (const [operations, error] of [
      [[{ operation: "unknown-operation", visibility: "tenant" }], "invalid_operation"],
      [[{ operation: "consultation-view", visibility: "unknown" }], "invalid_visibility"],
    ] as const) {
      const response = await request(db, cookie, "/api/roles", "POST", { name: `Invalid ${error}`, scopes: [], operations });
      expect(response.status).toBe(400);
      await expect(response.json()).resolves.toEqual({ error });
    }
  });

  it.each([
    { actorOperations: ["consultation-view"], method: "PUT", expectedStatus: 403 },
    { actorOperations: ["consultation-view"], method: "DELETE", expectedStatus: 403 },
    { actorOperations: ["role-manage"], method: "PUT", expectedStatus: 403 },
    { actorOperations: ["role-manage"], method: "DELETE", expectedStatus: 403 },
    { actorOperations: ["role-manage", "user-manage"], method: "PUT", expectedStatus: 200 },
    { actorOperations: ["role-manage", "user-manage"], method: "DELETE", expectedStatus: 204 },
  ] as const)("pins role mutation for $actorOperations $method (R11-4)", async ({ actorOperations, method, expectedStatus }) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const actorRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `${actorOperations.join("-")}-actor`,
      scopes: [],
      operations: actorOperations.map((operation) => ({ operation, visibility: "tenant" })),
    });
    expect(actorRoleResponse.status).toBe(201);
    const actorRoleId = ((await actorRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [actorRoleId] })).status).toBe(200);
    const targetRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `${actorOperations.join("-")}-target`,
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "tenant" }],
    });
    expect(targetRoleResponse.status).toBe(201);
    const targetRoleId = ((await targetRoleResponse.json()) as { role: { id: string } }).role.id;
    const actorCookie = await login(db, "staff@example.com");
    const response = await request(db, actorCookie, `/api/roles/${targetRoleId}`, method, method === "PUT" ? { name: "Updated target" } : undefined);
    expect(response.status).toBe(expectedStatus);
  });

  it.each(["role-manage", "data-upload"] as const)("accepts a viewable-organizations %s grant (R11-1)", async (operation) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const response = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `Viewable ${operation}`,
      scopes: [],
      operations: [{ operation, visibility: "viewable-organizations" }],
    });
    expect(response.status).toBe(201);
    await expect(response.json()).resolves.toMatchObject({ role: { operations: [{ operation, visibility: "viewable-organizations" }] } });
  });

  it("limits viewable role-manage to tenant-wide role routes and viewable user assignment (R11-2)", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable role manager",
      scopes: [],
      operations: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const targetRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", { name: "Role target", scopes: [] });
    expect(targetRoleResponse.status).toBe(201);
    const targetRoleId = ((await targetRoleResponse.json()) as { role: { id: string } }).role.id;
    const viewCookie = await login(db, "view@example.com");

    expect((await request(db, viewCookie, "/api/roles", "GET")).status).toBe(200);
    expect((await request(db, viewCookie, `/api/roles/${targetRoleId}`, "PUT", { name: "No edit" })).status).toBe(403);
    expect((await request(db, viewCookie, "/api/users/target-view/roles", "PUT", { roleIds: [] })).status).toBe(200);
    expect((await request(db, viewCookie, "/api/users/target-hidden/roles", "PUT", { roleIds: [] })).status).toBe(403);
  });

  it("lists tenant roles for viewable role-manage and keeps role mutations forbidden", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const viewRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable role manager",
      scopes: [],
      operations: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    });
    const targetRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Role listed for viewable manager",
      scopes: [],
      operations: [{ operation: "consultation-view", visibility: "tenant" }],
    });
    expect(viewRoleResponse.status).toBe(201);
    expect(targetRoleResponse.status).toBe(201);
    const viewRoleId = ((await viewRoleResponse.json()) as { role: { id: string } }).role.id;
    const targetRoleId = ((await targetRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [viewRoleId] })).status).toBe(200);
    const viewCookie = await login(db, "view@example.com");

    const listed = await request(db, viewCookie, "/api/roles", "GET");
    expect(listed.status).toBe(200);
    await expect(listed.json()).resolves.toMatchObject({ roles: expect.arrayContaining([expect.objectContaining({ id: targetRoleId })]) });
    expect(
      (
        await request(db, viewCookie, "/api/roles", "POST", {
          name: "Cannot create",
          scopes: [],
          operations: [{ operation: "consultation-view", visibility: "tenant" }],
        })
      ).status,
    ).toBe(403);
    expect((await request(db, viewCookie, `/api/roles/${targetRoleId}`, "PUT", { name: "Cannot update" })).status).toBe(403);
    expect((await request(db, viewCookie, `/api/roles/${targetRoleId}`, "DELETE")).status).toBe(403);
  });

  it.each([
    { roleOperations: [{ operation: "role-manage", visibility: "viewable-organizations" }], targetUserId: "target-view", expectedStatus: 200 },
    { roleOperations: [{ operation: "user-manage", visibility: "tenant" }], targetUserId: "target-view", expectedStatus: 403 },
    { roleOperations: [{ operation: "role-manage", visibility: "viewable-organizations" }], targetUserId: "target-hidden", expectedStatus: 403 },
  ] as const)("enforces viewable role assignment scopes for $targetUserId", async ({ roleOperations, targetUserId, expectedStatus }) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const viewRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable role manager",
      scopes: [],
      operations: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    });
    const assignedRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: `Delegated ${targetUserId}`,
      scopes: [],
      operations: roleOperations,
    });
    expect(viewRoleResponse.status).toBe(201);
    expect(assignedRoleResponse.status).toBe(201);
    const viewRoleId = ((await viewRoleResponse.json()) as { role: { id: string } }).role.id;
    const assignedRoleId = ((await assignedRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [viewRoleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), `/api/users/${targetUserId}/roles`, "PUT", { roleIds: [assignedRoleId] });
    expect(response.status).toBe(expectedStatus);
  });

  it("allows tenant-wide role-manage to read and mutate tenant roles", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Tenant role manager target",
      scopes: [],
      operations: [{ operation: "consultation-view", visibility: "tenant" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/roles", "GET")).status).toBe(200);
    const created = await request(db, ownerCookie, "/api/roles", "POST", { name: "Tenant created", scopes: [] });
    expect(created.status).toBe(201);
    expect((await request(db, ownerCookie, `/api/roles/${roleId}`, "PUT", { name: "Tenant updated" })).status).toBe(200);
    expect((await request(db, ownerCookie, `/api/roles/${roleId}`, "DELETE")).status).toBe(204);
  });

  it.each([
    {
      name: "rejects a legacy scope the viewable user manager does not hold",
      actorScopes: [],
      actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
      targetScopes: ["user-and-role"],
      targetOperations: [],
      expectedStatus: 403,
      expectedError: "scope_not_granted",
      expectedEmailPresent: false,
    },
    {
      name: "refuses user creation by a viewable-only user manager",
      actorScopes: [],
      actorOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
      targetScopes: [],
      targetOperations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
      expectedStatus: 403,
      expectedError: "scope_not_granted",
      expectedEmailPresent: false,
    },
    {
      name: "accepts a legacy scope held by the caller",
      actorScopes: ["user-and-role"],
      actorOperations: [],
      targetScopes: ["user-and-role"],
      targetOperations: [],
      expectedStatus: 201,
      expectedEmailPresent: true,
    },
  ] as const)("$name", async ({ actorScopes, actorOperations, targetScopes, targetOperations, expectedStatus, expectedError, expectedEmailPresent }) => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const actorRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "User creation actor",
      scopes: actorScopes,
      operations: actorOperations,
    });
    expect(actorRoleResponse.status).toBe(201);
    const actorRoleId = ((await actorRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [actorRoleId] })).status).toBe(200);
    const targetRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "User creation target",
      scopes: targetScopes,
      operations: targetOperations,
    });
    expect(targetRoleResponse.status).toBe(201);
    const targetRoleId = ((await targetRoleResponse.json()) as { role: { id: string } }).role.id;
    const actorCookie = await login(db, "staff@example.com");
    const email = "created-with-role@example.com";
    const response = await request(db, actorCookie, "/api/users", "POST", {
      name: "Created With Role",
      email,
      roleIds: [targetRoleId],
    });
    expect(response.status).toBe(expectedStatus);
    if (expectedError !== undefined) await expect(response.json()).resolves.toEqual({ error: expectedError });
    const listed = await request(db, ownerCookie, "/api/users", "GET");
    expect(listed.status).toBe(200);
    const users = (await listed.json()) as { users: Array<{ email: string }> };
    expect(users.users.some((user) => user.email === email)).toBe(expectedEmailPresent);
  });

  it("returns not found when approving a non-existent consultation (R11-5)", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const response = await request(db, ownerCookie, "/api/consultations/consultation-missing/approve?clientId=client-a", "POST");
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not found" });
  });

  it("lists only users in viewable organizations for a viewable user-manage grant (R2)", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const organizations = await createClientOrganizations(db, ownerCookie);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable user manager",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), "/api/users", "GET");
    expect(response.status).toBe(200);
    const users = (await response.json()) as { users: Array<{ id: string }> };
    expect(users.users.map((user) => user.id).sort()).toEqual(["target-view", "view-a"].sort());
    expect(organizations.clientAOrganizationId).toBeTruthy();
  });

  it.each([
    { visibility: "viewable-organizations", actorEmail: "view@example.com", targetUserId: "target-view", expectedStatus: 200, expectedClientIds: ["client-a"] },
    { visibility: "viewable-organizations", actorEmail: "view@example.com", targetUserId: "target-hidden", expectedStatus: 403, expectedClientIds: [] },
    { visibility: "tenant", actorEmail: "staff@example.com", targetUserId: "target-hidden", expectedStatus: 200, expectedClientIds: ["client-a"] },
  ] as const)(
    "enforces user-manage client writes for $visibility target $targetUserId",
    async ({ visibility, actorEmail, targetUserId, expectedStatus, expectedClientIds }) => {
      const { db } = await seed();
      const ownerCookie = await login(db, "owner@example.com");
      await createClientOrganizations(db, ownerCookie);
      const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
        name: `${visibility} user manager for client writes`,
        scopes: [],
        operations: [{ operation: "user-manage", visibility }],
      });
      expect(roleResponse.status).toBe(201);
      const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
      const actorUserId = actorEmail === "view@example.com" ? "view-a" : "staff-a";
      expect((await request(db, ownerCookie, `/api/users/${actorUserId}/roles`, "PUT", { roleIds: [roleId] })).status).toBe(200);
      expect((await request(db, ownerCookie, `/api/users/${actorUserId}/clients`, "PUT", { clientIds: ["client-a"] })).status).toBe(200);

      const response = await request(db, await login(db, actorEmail), `/api/users/${targetUserId}/clients`, "PUT", { clientIds: ["client-a"] });
      expect(response.status, await response.clone().text()).toBe(expectedStatus);
      const usersResponse = await request(db, ownerCookie, "/api/users", "GET");
      expect(usersResponse.status).toBe(200);
      const users = (await usersResponse.json()) as { users: Array<{ id: string; clientIds: string[] }> };
      expect(users.users.find((user) => user.id === targetUserId)?.clientIds).toEqual(expectedClientIds);
    },
  );

  it.each([
    { visibility: "tenant", actorEmail: "staff@example.com", targetUserId: "target-hidden", expectedStatus: 200, expectedClientIds: ["client-a"] },
    { visibility: "viewable-organizations", actorEmail: "view@example.com", targetUserId: "target-view", expectedStatus: 200, expectedClientIds: ["client-a"] },
  ] as const)(
    "enforces tenant client assignment scope for $visibility user-manage",
    async ({ visibility, actorEmail, targetUserId, expectedStatus, expectedClientIds }) => {
      const { db } = await seed();
      const ownerCookie = await login(db, "owner@example.com");
      await createClientOrganizations(db, ownerCookie);
      const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
        name: `${visibility} user manager without client assignment`,
        scopes: [],
        operations: [{ operation: "user-manage", visibility }],
      });
      expect(roleResponse.status).toBe(201);
      const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
      const actorUserId = actorEmail === "view@example.com" ? "view-a" : "staff-a";
      expect((await request(db, ownerCookie, `/api/users/${actorUserId}/roles`, "PUT", { roleIds: [roleId] })).status).toBe(200);
      expect((await request(db, ownerCookie, `/api/users/${actorUserId}/clients`, "PUT", { clientIds: ["client-a"] })).status).toBe(200);

      const response = await request(db, await login(db, actorEmail), `/api/users/${targetUserId}/clients`, "PUT", { clientIds: ["client-a"] });
      expect(response.status, await response.clone().text()).toBe(expectedStatus);
      const usersResponse = await request(db, ownerCookie, "/api/users", "GET");
      expect(usersResponse.status).toBe(200);
      const users = (await usersResponse.json()) as { users: Array<{ id: string; clientIds: string[] }> };
      expect(users.users.find((user) => user.id === targetUserId)?.clientIds).toEqual(expectedClientIds);
    },
  );

  it("lets a viewable user manager add and remove a viewable client without user_clients", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable client manager without assignments",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const actorClients = database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("view-a");
    expect(actorClients).toEqual([]);
    const cookie = await login(db, "view@example.com");
    const assigned = await request(db, cookie, "/api/users/target-view/clients", "PUT", { clientIds: ["client-a"] });
    expect(assigned.status).toBe(200);
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([{ client_id: "client-a" }]);
    const removed = await request(db, cookie, "/api/users/target-view/clients", "PUT", { clientIds: [] });
    expect(removed.status).toBe(200);
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([]);
  });

  it("refuses a non-viewable client for a viewable user manager and preserves rows", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable client manager non-viewable client",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), "/api/users/target-view/clients", "PUT", { clientIds: ["client-b"] });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([]);
  });

  it("keeps legacy-only client assignment limited to own assigned clients despite a view grant", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const organizations = await createClientOrganizations(db, ownerCookie);
    expect(
      (await request(db, ownerCookie, "/api/users/staff-a/organization-views", "PUT", { organizationIds: [organizations.clientAOrganizationId] })).status,
    ).toBe(200);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Legacy user and role client manager",
      scopes: ["user-and-role"],
      operations: [],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "staff@example.com"), "/api/users/target-view/clients", "PUT", { clientIds: ["client-a"] });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([]);
  });

  it("lets legacy and viewable user management assign the legacy caller's client outside view", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const organizations = await createClientOrganizations(db, ownerCookie);
    expect(
      (await request(db, ownerCookie, "/api/users/staff-a/organization-views", "PUT", { organizationIds: [organizations.clientAOrganizationId] })).status,
    ).toBe(200);
    const legacyRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Legacy user and role client manager mixed",
      scopes: ["user-and-role"],
      operations: [],
    });
    const viewableRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable user client manager mixed",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    expect(legacyRoleResponse.status).toBe(201);
    expect(viewableRoleResponse.status).toBe(201);
    const legacyRoleId = ((await legacyRoleResponse.json()) as { role: { id: string } }).role.id;
    const viewableRoleId = ((await viewableRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [legacyRoleId, viewableRoleId] })).status).toBe(200);
    expect((await request(db, ownerCookie, "/api/users/staff-a/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
    const response = await request(db, await login(db, "staff@example.com"), "/api/users/target-hidden/clients", "PUT", { clientIds: ["client-a"] });
    expect(response.status).toBe(200);
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-hidden")).toEqual([{ client_id: "client-a" }]);
  });

  it("does not let a viewable user manager widen client assignment through clientId", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    expect((await request(db, ownerCookie, "/api/users/target-view/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Query string viewable client manager",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), "/api/users/target-view/clients?clientId=client-b", "PUT", {
      clientIds: ["client-b"],
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([{ client_id: "client-a" }]);
  });

  it("does not let a legacy-only caller widen client assignment through clientId", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const organizations = await createClientOrganizations(db, ownerCookie);
    expect(
      (await request(db, ownerCookie, "/api/users/staff-a/organization-views", "PUT", { organizationIds: [organizations.clientAOrganizationId] })).status,
    ).toBe(200);
    expect((await request(db, ownerCookie, "/api/users/target-view/clients", "PUT", { clientIds: ["client-a"] })).status).toBe(200);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Query string legacy client manager",
      scopes: ["user-and-role"],
      operations: [],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "staff@example.com"), "/api/users/target-view/clients?clientId=client-b", "PUT", {
      clientIds: ["client-b"],
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([{ client_id: "client-a" }]);
  });

  it("does not let viewable role management plus legacy user-and-role assign a viewed client through clientId", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    const organizations = await createClientOrganizations(db, ownerCookie);
    expect(
      (await request(db, ownerCookie, "/api/users/staff-a/organization-views", "PUT", { organizationIds: [organizations.clientAOrganizationId] })).status,
    ).toBe(200);
    const legacyRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Query string legacy user and role",
      scopes: ["user-and-role"],
      operations: [],
    });
    const viewableRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Query string viewable role manager",
      scopes: [],
      operations: [{ operation: "role-manage", visibility: "viewable-organizations" }],
    });
    expect(legacyRoleResponse.status).toBe(201);
    expect(viewableRoleResponse.status).toBe(201);
    const legacyRoleId = ((await legacyRoleResponse.json()) as { role: { id: string } }).role.id;
    const viewableRoleId = ((await viewableRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/staff-a/roles", "PUT", { roleIds: [legacyRoleId, viewableRoleId] })).status).toBe(200);
    const response = await request(db, await login(db, "staff@example.com"), "/api/users/target-view/clients?clientId=client-a", "PUT", {
      clientIds: ["client-a"],
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: "client_not_granted" });
    expect(database.prepare("SELECT client_id FROM user_clients WHERE user_id=?").all("target-view")).toEqual([]);
  });

  it("uses tenant visibility when two user-manage grants have different visibility (R3)", async () => {
    const { db } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const viewRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Mixed user manager view",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "viewable-organizations" }],
    });
    const tenantRoleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Mixed user manager tenant",
      scopes: [],
      operations: [{ operation: "user-manage", visibility: "tenant" }],
    });
    expect(viewRoleResponse.status).toBe(201);
    expect(tenantRoleResponse.status).toBe(201);
    const viewRoleId = ((await viewRoleResponse.json()) as { role: { id: string } }).role.id;
    const tenantRoleId = ((await tenantRoleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [viewRoleId, tenantRoleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), "/api/users", "GET");
    expect(response.status).toBe(200);
    const users = (await response.json()) as { users: Array<{ id: string }> };
    expect(users.users.map((user) => user.id).sort()).toEqual(["none-a", "owner-a", "staff-a", "target-hidden", "target-view", "view-a"].sort());
  });

  it("allows a viewer to rename an organization with viewable organization-manage (R4)", async () => {
    const { db, database } = await seed();
    const ownerCookie = await login(db, "owner@example.com");
    await createClientOrganizations(db, ownerCookie);
    const departmentResponse = await request(db, ownerCookie, "/api/organizations", "POST", { kind: "department", name: "Department" });
    expect(departmentResponse.status).toBe(201);
    const departmentId = ((await departmentResponse.json()) as { organization: { id: string } }).organization.id;
    const viewGrantResponse = await request(db, ownerCookie, "/api/users/view-a/organization-views", "PUT", { organizationIds: [departmentId] });
    expect(viewGrantResponse.status).toBe(200);
    const roleResponse = await request(db, ownerCookie, "/api/roles", "POST", {
      name: "Viewable organization manager",
      scopes: [],
      operations: [{ operation: "organization-manage", visibility: "viewable-organizations" }],
    });
    expect(roleResponse.status).toBe(201);
    const roleId = ((await roleResponse.json()) as { role: { id: string } }).role.id;
    expect((await request(db, ownerCookie, "/api/users/view-a/roles", "PUT", { roleIds: [roleId] })).status).toBe(200);
    const response = await request(db, await login(db, "view@example.com"), `/api/organizations/${departmentId}`, "PUT", { name: "Should stay unchanged" });
    expect(response.status).toBe(200);
    expect(database.prepare("SELECT name FROM organizations WHERE id=?").get(departmentId)).toEqual({ name: "Should stay unchanged" });
  });

  it("refuses a legacy organization-scope viewer who is not a member when renaming", async () => {
    const { db, database } = await seed();
    database
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
      .run("org-b", "tenant-a", "department", "Dept B", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
    database.prepare("INSERT INTO organization_view_grants(user_id,organization_id) VALUES (?,?)").run("staff-a", "org-b");
    const response = await request(db, await login(db, "staff@example.com"), "/api/organizations/org-b", "PUT", { name: "Legacy rename" });
    expect(response.status).toBe(403);
    expect(database.prepare("SELECT name FROM organizations WHERE id=?").get("org-b")).toEqual({ name: "Dept B" });
  });
});
