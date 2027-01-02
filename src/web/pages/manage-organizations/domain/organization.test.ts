import { describe, expect, it } from "vitest";
import type { OrganizationRecord } from "./organization";
import { clientsWithoutOrganization, organizationGroupFromSearch, organizationsOfGroup, validateDepartmentName } from "./organization";

const organizations: OrganizationRecord[] = [
  { id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: [], viewerUserIds: [] },
  { id: "org-2", kind: "client", name: "株式会社A", clientId: "client-a", memberUserIds: [], viewerUserIds: [] },
];

describe("organization groups", () => {
  it.each([
    { search: "", group: "affiliation" },
    { search: "?group=client", group: "client" },
    { search: "?group=unknown", group: "affiliation" },
  ])("reads group from $search as $group", ({ search, group }) => {
    expect(organizationGroupFromSearch(search)).toBe(group);
  });

  it("filters organizations by group", () => {
    expect(organizationsOfGroup("affiliation", organizations).map((organization) => organization.name)).toEqual(["総務"]);
    expect(organizationsOfGroup("client", organizations).map((organization) => organization.name)).toEqual(["株式会社A"]);
  });

  it("offers only clients that have no organization yet", () => {
    const clients = [
      { id: "client-a", name: "株式会社A" },
      { id: "client-b", name: "株式会社B" },
    ];
    expect(clientsWithoutOrganization(clients, organizations)).toEqual([{ id: "client-b", name: "株式会社B" }]);
  });

  it.each([
    { name: "総務", error: null },
    { name: " ", error: "name-required" },
  ])("validates department name $name", ({ name, error }) => {
    expect(validateDepartmentName(name)).toBe(error);
  });
});
