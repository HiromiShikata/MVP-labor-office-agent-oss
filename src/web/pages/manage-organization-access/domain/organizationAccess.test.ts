import { describe, expect, it } from "vitest";
import type { OrganizationRecord } from "../../manage-organizations/domain/organization";
import {
  addableOrganizations,
  selectedUserIdFromSearch,
  viewableOrganizationIds,
  withoutViewableOrganization,
  withViewableOrganization,
} from "./organizationAccess";

const organizations: OrganizationRecord[] = [
  { id: "org-1", kind: "department", name: "総務", clientId: null, memberUserIds: [], viewerUserIds: ["user-1"] },
  { id: "org-2", kind: "client", name: "株式会社A", clientId: "client-a", memberUserIds: [], viewerUserIds: [] },
];

describe("organization access", () => {
  it("reads the selected user from the URL", () => {
    expect(selectedUserIdFromSearch("?user=user-1")).toBe("user-1");
    expect(selectedUserIdFromSearch("")).toBeNull();
  });

  it("lists viewable and addable organizations for a user", () => {
    expect(viewableOrganizationIds("user-1", organizations)).toEqual(["org-1"]);
    expect(addableOrganizations("user-1", organizations).map((organization) => organization.id)).toEqual(["org-2"]);
  });

  it("adds and removes one organization without duplicates", () => {
    expect(withViewableOrganization(["org-1"], "org-2")).toEqual(["org-1", "org-2"]);
    expect(withViewableOrganization(["org-1"], "org-1")).toEqual(["org-1"]);
    expect(withoutViewableOrganization(["org-1", "org-2"], "org-1")).toEqual(["org-2"]);
  });
});
