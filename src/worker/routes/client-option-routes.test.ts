import { describe, expect, it, vi } from "vitest";
import type { User } from "../../domain/user/user";
import app from "../index";

const actor = (id: string, role: User["role"], tenantId: string | null = "tenant-a"): User => ({
  id,
  role,
  tenantId,
  email: `${id}@example.com`,
  createdAt: "2026-01-01T00:00:00Z",
});
const actors: Record<string, User> = {
  admin: actor("admin", "SuperAdmin", null),
  owner: actor("owner", "Owner"),
  organization: actor("organization", null),
  organizationView: actor("organizationView", null),
  user: actor("user", null),
  userView: actor("userView", null),
  plain: actor("plain", null),
};
const grants: Record<string, Array<{ operation: string; visibility: string }>> = {
  organization: [{ operation: "organization-manage", visibility: "tenant" }],
  organizationView: [{ operation: "organization-manage", visibility: "viewable-organizations" }],
  user: [{ operation: "user-manage", visibility: "tenant" }],
  userView: [{ operation: "user-manage", visibility: "viewable-organizations" }],
};
vi.mock("../../domain/usecase/user-session-resolve", () => ({ userSessionResolve: async ({ token }: { token: string }) => actors[token] ?? null }));
vi.mock("../../adapter/d1/D1OrganizationRepository", () => ({
  D1OrganizationRepository: class {
    async listMembershipsForUser() {
      return [];
    }
    async listSummariesByTenant() {
      return [];
    }
  },
}));
vi.mock("../../adapter/d1/D1RoleRepository", () => ({
  D1RoleRepository: class {
    async listScopesForUser() {
      return [];
    }
    async listOperationsForUser(_tenant: string, id: string) {
      return grants[id] ?? [];
    }
  },
}));
const clients = [
  { id: "client-a", name: "Client A" },
  { id: "client-b", name: "Client B" },
];
const db = {
  prepare: () => ({
    bind: (...values: unknown[]) => ({
      all: async () => ({ results: values.includes("userView") ? [clients[0]] : clients }),
    }),
  }),
};
const env = { DB: db, TENANT_AUTH_ENABLED: "true", WEB_SCREENS_ENABLED: "true" } as never;
const request = (path: string, id: string) => app.request(path, { headers: { cookie: `__Host-session=${id}` } }, env);

describe("client option routes", () => {
  it.each([
    ["/api/organizations/client-options", "owner", clients],
    ["/api/organizations/client-options", "organization", clients],
    ["/api/users/assignable-clients", "owner", clients],
    ["/api/users/assignable-clients", "user", clients],
    ["/api/users/assignable-clients", "userView", [clients[0]]],
  ])("returns client IDs and names for %s to %s", async (path, id, expected) => {
    const response = await request(path, id);
    expect(response.status).toBe(200);
    const body = (await response.json()) as { clients: Array<{ id: string; name: string }> };
    expect(body.clients.map(({ id, name }) => ({ id, name }))).toEqual(expected);
  });
  it.each([
    ["/api/organizations/client-options", "admin"],
    ["/api/organizations/client-options", "organizationView"],
    ["/api/organizations/client-options", "user"],
    ["/api/organizations/client-options", "plain"],
    ["/api/users/assignable-clients", "admin"],
    ["/api/users/assignable-clients", "organization"],
    ["/api/users/assignable-clients", "plain"],
  ])("rejects %s for %s", async (path, id) => {
    const response = await request(path, id);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });
});
