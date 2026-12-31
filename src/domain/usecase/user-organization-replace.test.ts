import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { OrganizationRepository, OrganizationSummary } from "./adapter-interface/repository/organization-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { replaceUserOrganizations } from "./user-organization-replace";

const owner: User = { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" };
const member: User = { id: "staff-a", tenantId: "tenant-a", email: "staff@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" };
const organization = (id: string, memberUserIds: string[], viewerUserIds: string[] = []): OrganizationSummary => ({
  id,
  tenantId: "tenant-a",
  kind: "department",
  name: id,
  clientId: null,
  memberUserIds,
  viewerUserIds,
  createdAt: "2026-12-27T00:00:00.000Z",
  updatedAt: "2026-12-27T00:00:00.000Z",
});
const ports = (organizations: OrganizationSummary[], userFound = true) => {
  const calls: Array<{ kind: string; value: unknown }> = [];
  const organizationRepository = {
    listSummariesByTenant: async () => organizations,
    replaceMemberships: async (value: unknown) => void calls.push({ kind: "membership", value }),
    replaceViewGrants: async (value: unknown) => void calls.push({ kind: "view", value }),
  } as unknown as OrganizationRepository;
  const userRepository = { findByIdInTenant: async () => (userFound ? { id: "staff-b" } : null) } as unknown as UserRepository;
  return { ports: { organizationRepository, userRepository }, calls };
};

describe("replaceUserOrganizations", () => {
  it.each([
    [owner, "owner-a", ["org-a"], false, [organization("org-a", [])], { ok: false, error: "user_not_found" }],
    [owner, "staff-b", ["org-missing"], true, [organization("org-a", [])], { ok: false, error: "organization_not_found" }],
    [member, "staff-b", ["org-b"], true, [organization("org-a", ["staff-a"]), organization("org-b", [])], { ok: false, error: "organization_not_assigned" }],
    [member, "staff-b", ["org-a"], true, [organization("org-a", [], ["staff-a"])], { ok: false, error: "organization_not_assigned" }],
  ] as const)("refuses %s replacing %s with %j", async (actor, userId, organizationIds, userFound, organizations, expected) => {
    const { ports: replacePorts, calls } = ports([...organizations], userFound);
    await expect(replaceUserOrganizations(replacePorts, { actor, userId, organizationIds: [...organizationIds], grant: "membership" })).resolves.toEqual(
      expected,
    );
    expect(calls).toEqual([]);
  });

  it("lets an Owner replace every tenant organization and passes all of them as manageable", async () => {
    const { ports: replacePorts, calls } = ports([organization("org-a", []), organization("org-b", [])]);
    await expect(
      replaceUserOrganizations(replacePorts, { actor: owner, userId: "staff-b", organizationIds: ["org-a", "org-a"], grant: "membership" }),
    ).resolves.toEqual({
      ok: true,
      organizationIds: ["org-a"],
    });
    expect(calls).toEqual([{ kind: "membership", value: { userId: "staff-b", organizationIds: ["org-a"], manageableOrganizationIds: ["org-a", "org-b"] } }]);
  });

  it("limits a member's manageable set to organizations the member belongs to, and writes view grants separately", async () => {
    const { ports: replacePorts, calls } = ports([organization("org-a", ["staff-a"]), organization("org-b", [], ["staff-a"])]);
    await expect(replaceUserOrganizations(replacePorts, { actor: member, userId: "staff-b", organizationIds: ["org-a"], grant: "view" })).resolves.toEqual({
      ok: true,
      organizationIds: ["org-a"],
    });
    expect(calls).toEqual([{ kind: "view", value: { userId: "staff-b", organizationIds: ["org-a"], manageableOrganizationIds: ["org-a"] } }]);
  });
});
