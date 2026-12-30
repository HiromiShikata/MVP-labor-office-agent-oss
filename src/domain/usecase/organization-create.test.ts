import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { OrganizationRepository, OrganizationSummary } from "./adapter-interface/repository/organization-repository";
import { createOrganization } from "./organization-create";

const owner: User = { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" };
const superAdmin: User = { id: "admin", tenantId: null, email: "admin@example.com", role: "SuperAdmin", createdAt: "2026-12-27T00:00:00.000Z" };
const existing: OrganizationSummary = {
  id: "org-client",
  tenantId: "tenant-a",
  kind: "client",
  name: "Client A",
  clientId: "client-a",
  memberUserIds: [],
  viewerUserIds: [],
  createdAt: "2026-12-27T00:00:00.000Z",
  updatedAt: "2026-12-27T00:00:00.000Z",
};
const repository = (organizations: OrganizationSummary[] = [existing]) => {
  const inserted: unknown[] = [];
  const port = {
    listSummariesByTenant: async () => organizations,
    findClientNameInTenant: async (tenantId: string, clientId: string) => (tenantId === "tenant-a" && clientId === "client-a" ? "Client A" : null),
    insertDepartment: async (value: unknown) => void inserted.push(value),
    insertClient: async (value: unknown) => void inserted.push(value),
  } as unknown as OrganizationRepository;
  return { port, inserted };
};
const newId = () => "org-new";
const at = "2026-12-28T00:00:00.000Z";

describe("createOrganization", () => {
  it.each([
    [superAdmin, { kind: "department" as const, name: "Sales" }, { ok: false, error: "forbidden" }],
    [owner, { kind: "department" as const, name: "   " }, { ok: false, error: "invalid_organization_name" }],
    [owner, { kind: "department" as const, name: "x".repeat(65) }, { ok: false, error: "invalid_organization_name" }],
    [owner, { kind: "client" as const, clientId: "client-b" }, { ok: false, error: "client_not_found" }],
    [owner, { kind: "client" as const, clientId: "client-a" }, { ok: false, error: "client_already_organized" }],
  ])("rejects %j without writing", async (actor, input, expected) => {
    const { port, inserted } = repository();
    await expect(createOrganization({ organizationRepository: port }, { actor, input }, at, newId)).resolves.toEqual(expected);
    expect(inserted).toEqual([]);
  });

  it("trims a department name and inserts it for the actor's tenant", async () => {
    const { port, inserted } = repository();
    const result = await createOrganization({ organizationRepository: port }, { actor: owner, input: { kind: "department", name: "  Sales  " } }, at, newId);
    expect(result).toEqual({
      ok: true,
      organization: {
        id: "org-new",
        tenantId: "tenant-a",
        kind: "department",
        name: "Sales",
        clientId: null,
        memberUserIds: [],
        viewerUserIds: [],
        createdAt: at,
        updatedAt: at,
      },
    });
    expect(inserted).toEqual([{ id: "org-new", tenantId: "tenant-a", name: "Sales", createdAt: at }]);
  });

  it("names a client organization after the client row and does not copy a separate name", async () => {
    const { port, inserted } = repository([]);
    const result = await createOrganization({ organizationRepository: port }, { actor: owner, input: { kind: "client", clientId: "client-a" } }, at, newId);
    expect(result).toMatchObject({ ok: true, organization: { kind: "client", name: "Client A", clientId: "client-a" } });
    expect(inserted).toEqual([{ id: "org-new", tenantId: "tenant-a", clientId: "client-a", createdAt: at }]);
  });
});
