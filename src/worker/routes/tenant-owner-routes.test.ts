import { describe, expect, it, vi } from "vitest";
import type { User } from "../../domain/user/user";
import app from "../index";

const actors: Record<string, User> = {
  admin: { id: "admin", tenantId: null, email: "admin@example.com", role: "SuperAdmin", createdAt: "2026-01-01T00:00:00Z" },
  owner: { id: "owner", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-01-01T00:00:00Z" },
  staff: { id: "staff", tenantId: "tenant-a", email: "staff@example.com", role: null, createdAt: "2026-01-01T00:00:00Z" },
};

vi.mock("../../domain/usecase/user-session-resolve", () => ({ userSessionResolve: async ({ token }: { token: string }) => actors[token] ?? null }));
vi.mock("../../adapter/d1/D1OrganizationRepository", () => ({
  D1OrganizationRepository: class {
    async listMembershipsForUser() {
      return [];
    }
  },
}));
vi.mock("../../domain/usecase/tenant-owner-replace", () => ({
  replaceTenantOwner: vi.fn(async (_ports: unknown, input: { tenantId: string; ownerName: string; ownerEmail: string }) => {
    if (input.tenantId === "missing") return { ok: false, error: "tenant_not_found" };
    if (!input.ownerName) return { ok: false, error: "invalid_owner_name" };
    if (!input.ownerEmail.includes("@")) return { ok: false, error: "invalid_owner_email" };
    return { ok: true, tenant: { id: input.tenantId, ownerName: input.ownerName, ownerEmail: input.ownerEmail }, initialPassword: "initial-password" };
  }),
}));

const env = { DB: {}, TENANT_AUTH_ENABLED: "true", WEB_SCREENS_ENABLED: "true" } as never;
const request = (actor: string, tenantId: string, body: unknown) =>
  app.request(
    `/api/tenants/${tenantId}/owner`,
    {
      method: "PUT",
      headers: { cookie: `__Host-session=${actor}`, "content-type": "application/json" },
      body: JSON.stringify(body),
    },
    env,
  );
const valid = { ownerName: "New Owner", ownerEmail: "new-owner@example.com" };

describe("PUT /api/tenants/:id/owner", () => {
  it("lets a SuperAdmin replace an Owner", async () => {
    const response = await request("admin", "tenant-a", valid);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ tenant: { id: "tenant-a", ...valid }, initialPassword: "initial-password" });
  });
  it.each(["owner", "staff"])("rejects a non-SuperAdmin: %s", async (actor) => {
    const response = await request(actor, "tenant-a", valid);
    expect(response.status).toBe(403);
    expect(await response.json()).toEqual({ error: "forbidden" });
  });
  it.each([
    ["empty owner name", { ownerName: "", ownerEmail: valid.ownerEmail }],
    ["invalid owner email", { ownerName: valid.ownerName, ownerEmail: "invalid" }],
  ])("rejects %s", async (_name, body) => {
    expect((await request("admin", "tenant-a", body)).status).toBe(400);
  });
  it("returns 404 for an unknown tenant", async () => {
    const response = await request("admin", "missing", valid);
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ error: "tenant_not_found" });
  });
});
