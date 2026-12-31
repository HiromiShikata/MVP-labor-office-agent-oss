import { describe, expect, it } from "vitest";
import { deserializeFixture, request, seed, snapshot } from "./role-permission-matrix.helpers";

type Operation =
  | "consultation-view"
  | "answer-draft-edit"
  | "answer-approve-reply"
  | "procedure-draft-edit"
  | "procedure-approve"
  | "client-and-employee-register"
  | "evidence-register"
  | "subsidy-candidate-view-update"
  | "ai-usage-record-view"
  | "user-manage"
  | "organization-manage"
  | "role-manage"
  | "data-upload";

const operations: Operation[] = [
  "consultation-view",
  "answer-draft-edit",
  "answer-approve-reply",
  "procedure-draft-edit",
  "procedure-approve",
  "client-and-employee-register",
  "evidence-register",
  "subsidy-candidate-view-update",
  "ai-usage-record-view",
  "user-manage",
  "organization-manage",
  "role-manage",
  "data-upload",
];
const statusRefused = (status: number) => expect([400, 403, 404]).toContain(status);
const fixture = await seed();
const fixtureImage = fixture.database.serialize();
const clone = () => deserializeFixture(fixtureImage);
const roleBody = (operation: Operation, visibility: "tenant" | "viewable-organizations") => ({
  name: `${operation}-${visibility}-new`,
  scopes: [],
  operations: [{ operation, visibility }],
});

describe("role permission boundaries", { timeout: 120000 }, () => {
  it.each(
    operations.flatMap((operation) => [
      { operation, visibility: "tenant" as const },
      { operation, visibility: "viewable-organizations" as const },
    ]),
  )("saves and reads $operation at $visibility visibility", async ({ operation, visibility }) => {
    const { db } = clone();
    const created = await request(db, "__Host-session=matrix-Owner A", "/api/roles", "POST", roleBody(operation, visibility));
    expect(created.status).toBe(201);
    const roles = (await (await request(db, "__Host-session=matrix-Owner A", "/api/roles", "GET")).json()) as {
      roles: Array<{ name: string; operations: Array<{ operation: Operation; visibility: string }> }>;
    };
    const role = roles.roles.find(({ name }) => name === `${operation}-${visibility}-new`);
    expect(role?.operations).toEqual([{ operation, visibility }]);
  });

  it.each([
    { path: "/api/consultations", key: "consultations" },
    { path: "/api/procedures", key: "procedures" },
    { path: "/api/grant-candidates", key: "candidates" },
    { path: "/api/users", key: "users" },
    { path: "/api/organizations", key: "organizations" },
    { path: "/api/roles", key: "roles" },
  ])("does not list tenant-a records on tenant-b $path", async ({ path, key }) => {
    const { db } = clone();
    const response = await request(db, "__Host-session=matrix-Owner B", path, "GET");
    expect(response.status).toBe(200);
    const body = (await response.json()) as Record<string, Array<{ id?: string; tenantId?: string; tenant_id?: string }>>;
    expect(body[key].every((record) => record.tenantId !== "tenant-a" && record.tenant_id !== "tenant-a" && !record.id?.includes("tenant-a"))).toBe(true);
  });

  it.each([
    { path: "/api/consultations/consultation-hidden?clientId=client-a", method: "GET", sessions: ["consultation-view V"] },
    { path: "/api/consultations/consultation-hidden/approve?clientId=client-a", method: "POST", sessions: ["answer-approve-reply V"] },
    { path: "/api/consultations/consultation-hidden/review-request?clientId=client-a", method: "POST", sessions: ["answer-draft-edit V"] },
    { path: "/api/procedures/procedure-hidden?clientId=client-a", method: "GET", sessions: ["procedure-draft-edit V", "procedure-approve V"] },
    { path: "/api/procedures/bulk-approve?clientId=client-a", method: "POST", sessions: ["procedure-approve V"] },
  ])("refuses an out-of-range record with a visible client id: $path", async ({ path, method, sessions }) => {
    for (const session of sessions) {
      const { db } = clone();
      const control = await request(
        db,
        `__Host-session=matrix-${session}`,
        path.replace("hidden", "tenant-a"),
        method,
        method === "POST" ? { procedureCaseIds: ["procedure-tenant-a"] } : undefined,
      );
      expect(control.status).toBe(200);
    }
    const { db, database } = clone();
    const before = snapshot(database);
    const response = await request(
      db,
      `__Host-session=matrix-${sessions[0]}`,
      path,
      method,
      method === "POST" ? { procedureCaseIds: ["procedure-hidden"] } : undefined,
    );
    if (path.includes("/bulk-approve")) {
      const body = await response.text();
      expect(database.prepare("SELECT status FROM procedure_cases WHERE id = ?").get("procedure-hidden")).toEqual({ status: "drafted" });
      expect(body).toContain('"procedureCaseId":"procedure-hidden"');
      expect(body.toLowerCase()).toContain("forbidden");
      expect(body.toLowerCase()).not.toContain("approved");
    } else {
      statusRefused(response.status);
      expect(snapshot(database)).toEqual(before);
    }
  });

  it.each([
    { path: "/api/consultations/consultation-tenant-a?clientId=client-b", method: "GET" },
    { path: "/api/consultations/consultation-tenant-a/approve?clientId=client-b", method: "POST" },
    { path: "/api/consultations/consultation-tenant-a/review-request?clientId=client-b", method: "POST" },
    { path: "/api/procedures/procedure-tenant-a?clientId=client-b", method: "GET" },
    { path: "/api/procedures/bulk-approve?clientId=client-b", method: "POST" },
  ])("refuses tenant-a records for tenant-b using tenant-b client id: $path", async ({ path, method }) => {
    const { db, database } = clone();
    const before = snapshot(database);
    const response = await request(
      db,
      "__Host-session=matrix-Owner B",
      path,
      method,
      method === "POST" ? { procedureCaseIds: ["procedure-tenant-a"] } : undefined,
    );
    if (path.includes("/bulk-approve")) {
      expect(response.status).toBe(200);
      const body = (await response.json()) as { results: Array<Record<string, unknown>> };
      const refused = body.results.filter((result) => result.procedureCaseId === "procedure-tenant-a");
      expect(refused.length).toBeGreaterThan(0);
      expect(refused.every((result) => result.error === "forbidden" || result.error === "not_found")).toBe(true);
      expect(refused.every((result) => Object.keys(result).every((key) => key === "procedureCaseId" || key === "error"))).toBe(true);
      expect(database.prepare("SELECT status FROM procedure_cases WHERE id = ?").get("procedure-tenant-a")).toEqual({ status: "drafted" });
      expect(snapshot(database).filter(([table]) => table !== "audit_events")).toEqual(before.filter(([table]) => table !== "audit_events"));
    } else {
      statusRefused(response.status);
      expect(snapshot(database)).toEqual(before);
    }
  });

  it.each([
    ["target-view", "/api/users/target-view/organizations", { organizationIds: ["department-hidden"] }],
    ["target-view", "/api/users/target-view/organization-views", { organizationIds: ["department-hidden"] }],
    ["user-manage-v", "/api/users/user-manage-v/organizations", { organizationIds: ["department-hidden"] }],
    ["user-manage-v", "/api/users/user-manage-v/organization-views", { organizationIds: ["department-hidden"] }],
    ["target-hidden", "/api/users/target-hidden/organizations", { organizationIds: ["department-a"] }],
    ["target-hidden", "/api/users/target-hidden/organization-views", { organizationIds: ["department-a"] }],
  ])("does not grant hidden organization through %s", async (target, path, body) => {
    const { db, database } = clone();
    const before = snapshot(database);
    const response = await request(db, "__Host-session=matrix-user-manage V", path, "PUT", body);
    statusRefused(response.status);
    expect(snapshot(database)).toEqual(before);
    expect(
      database.prepare("SELECT organization_id FROM organization_view_grants WHERE user_id = ? AND organization_id = ?").all(target, "department-hidden"),
    ).toEqual([]);
  });

  it.each(operations)("delegates %s only within the caller operation and visibility", async (operation) => {
    const { db, database } = clone();
    if (operation !== "role-manage") {
      database
        .prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)")
        .run("role-manage-tenant", operation, "viewable-organizations");
    }
    for (const visibility of ["tenant", "viewable-organizations"] as const) {
      const roleId = `delegated-${operation}-${visibility}`;
      database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run(roleId, "tenant-a", roleId, "2026-12-27T00:00:00.000Z");
      database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run(roleId, operation, visibility);
      const response = await request(
        db,
        `__Host-session=matrix-role-manage ${operation === "role-manage" ? "V" : "T"}`,
        "/api/users/target-view/roles",
        "PUT",
        { roleIds: [roleId] },
      );
      if (visibility === "tenant") statusRefused(response.status);
      else expect(response.status).toBe(200);
    }
  });

  it("refuses delegation when the caller has only role management or viewable role management", async () => {
    const { db, database } = clone();
    for (const operation of operations.filter((candidate) => candidate !== "role-manage")) {
      for (const visibility of ["tenant", "viewable-organizations"] as const) {
        const roleId = `delegation-${operation}-${visibility}`;
        database.prepare("INSERT INTO roles(id,tenant_id,name,created_at) VALUES (?,?,?,?)").run(roleId, "tenant-a", roleId, "2026-12-27T00:00:00.000Z");
        database.prepare("INSERT INTO role_operations(role_id,operation,visibility) VALUES (?,?,?)").run(roleId, operation, visibility);
        const response = await request(db, "__Host-session=matrix-role-manage T", "/api/users/target-view/roles", "PUT", { roleIds: [roleId] });
        statusRefused(response.status);
      }
    }
  });

  it("refuses cross-tenant organization and client references", async () => {
    const { db, database } = clone();
    database
      .prepare("INSERT INTO organizations(id,tenant_id,kind,name,client_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?)")
      .run("department-b", "tenant-b", "department", "Department B", null, "2026-12-27T00:00:00.000Z", "2026-12-27T00:00:00.000Z");
    const before = snapshot(database);
    const organization = await request(db, "__Host-session=matrix-Owner A", "/api/users/staff-a/organizations", "PUT", { organizationIds: ["department-b"] });
    const client = await request(db, "__Host-session=matrix-Owner A", "/api/users/staff-a/clients", "PUT", { clientIds: ["client-b"] });
    statusRefused(organization.status);
    statusRefused(client.status);
    expect(snapshot(database)).toEqual(before);
  });
});
