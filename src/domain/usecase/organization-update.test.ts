import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { OrganizationRepository, OrganizationSummary } from "./adapter-interface/repository/organization-repository";
import { updateOrganizationName } from "./organization-update";

const owner: User = { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" };
const member: User = { id: "staff-a", tenantId: "tenant-a", email: "staff@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" };
const viewer: User = { id: "staff-b", tenantId: "tenant-a", email: "viewer@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" };
const department = (overrides: Partial<OrganizationSummary> = {}): OrganizationSummary => ({
  id: "org-a",
  tenantId: "tenant-a",
  kind: "department",
  name: "Dept A",
  clientId: null,
  memberUserIds: ["staff-a"],
  viewerUserIds: ["staff-b"],
  createdAt: "2026-12-27T00:00:00.000Z",
  updatedAt: "2026-12-27T00:00:00.000Z",
  ...overrides,
});
const repository = (organizations: OrganizationSummary[]) => {
  const updated: unknown[] = [];
  const port = {
    listSummariesByTenant: async () => organizations,
    updateDepartmentName: async (value: unknown) => void updated.push(value),
  } as unknown as OrganizationRepository;
  return { port, updated };
};
const at = "2026-12-28T00:00:00.000Z";

describe("updateOrganizationName", () => {
  it("allows a viewer to rename when operationVisibility is null", async () => {
    const { port, updated } = repository([department()]);
    await expect(
      updateOrganizationName(
        { organizationRepository: port },
        { actor: viewer, organizationId: "org-a", name: "Renamed", operationVisibility: null as never },
        at,
      ),
    ).resolves.toMatchObject({ ok: true, organization: { name: "Renamed" } });
    expect(updated).toEqual([{ organizationId: "org-a", name: "Renamed", updatedAt: at }]);
  });

  it("forbids a viewer rename when operationVisibility is absent", async () => {
    const { port, updated } = repository([department()]);
    await expect(updateOrganizationName({ organizationRepository: port }, { actor: viewer, organizationId: "org-a", name: "Renamed" }, at)).resolves.toEqual({
      ok: false,
      error: "forbidden",
    });
    expect(updated).toEqual([]);
  });

  it("allows an owner to rename when operationVisibility is null", async () => {
    const { port, updated } = repository([department()]);
    await expect(
      updateOrganizationName(
        { organizationRepository: port },
        { actor: owner, organizationId: "org-a", name: "Renamed", operationVisibility: null as never },
        at,
      ),
    ).resolves.toMatchObject({ ok: true, organization: { name: "Renamed" } });
    expect(updated).toEqual([{ organizationId: "org-a", name: "Renamed", updatedAt: at }]);
  });

  it.each([
    [owner, "org-missing", "Renamed", [department()], { ok: false, error: "organization_not_found" }],
    [{ ...member, id: "outsider" }, "org-a", "Renamed", [department()], { ok: false, error: "organization_not_assigned" }],
    [viewer, "org-a", "Renamed", [department()], { ok: false, error: "forbidden" }],
    [
      owner,
      "org-a",
      "Renamed",
      [department({ kind: "client", name: "Client A", clientId: "client-a" })],
      { ok: false, error: "client_organization_not_renamable" },
    ],
    [owner, "org-a", "   ", [department()], { ok: false, error: "invalid_organization_name" }],
    [member, "org-a", "  Renamed  ", [department()], { ok: true, organization: department({ name: "Renamed", updatedAt: at }) }],
  ] as const)("returns %j for %s", async (actor, organizationId, name, organizations, expected) => {
    const { port, updated } = repository([...organizations]);
    await expect(updateOrganizationName({ organizationRepository: port }, { actor, organizationId, name }, at)).resolves.toEqual(expected);
    expect(updated).toEqual(expected.ok ? [{ organizationId: "org-a", name: "Renamed", updatedAt: at }] : []);
  });

  it.each([
    {
      actor: { ...member, id: "tenant-actor" },
      organization: department(),
      operationVisibility: "tenant",
      expected: { ok: true, organization: department({ name: "Renamed", updatedAt: at }) },
    },
    {
      actor: { ...member, id: "outsider" },
      organization: department(),
      operationVisibility: "viewable-organizations",
      expected: { ok: false, error: "organization_not_assigned" },
    },
    {
      actor: { ...member, id: "tenant-actor" },
      organization: department({ kind: "client", name: "Client A", clientId: "client-a" }),
      operationVisibility: "tenant",
      expected: { ok: false, error: "client_organization_not_renamable" },
    },
  ] as const)("handles %s organization-manage rename", async ({ actor, organization, operationVisibility, expected }) => {
    const { port, updated } = repository([organization]);
    await expect(
      updateOrganizationName({ organizationRepository: port }, { actor, organizationId: organization.id, name: " Renamed ", operationVisibility }, at),
    ).resolves.toEqual(expected);
    expect(updated).toEqual(expected.ok ? [{ organizationId: organization.id, name: "Renamed", updatedAt: at }] : []);
  });
});
