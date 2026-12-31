import { describe, expect, it } from "vitest";
import type { OrganizationOption, RoleOption, UserIssueInput, UserRecord } from "./user";
import { organizationNamesOfUser, roleNamesOfUser, userIssueErrorMessage, validateUserIssueInput } from "./user";

const valid: UserIssueInput = { name: "架空太郎", email: "staff@example.com", roleId: "role-1", organizationId: null };

describe("validateUserIssueInput", () => {
  it.each([
    { input: valid, error: null },
    { input: { ...valid, name: " " }, error: "name-required" },
    { input: { ...valid, email: "staff" }, error: "email-invalid" },
    { input: { ...valid, roleId: null }, error: "role-required" },
  ])("returns $error", ({ input, error }) => {
    expect(validateUserIssueInput(input)).toBe(error);
  });

  it("gives a message for each error", () => {
    expect(userIssueErrorMessage("role-required")).toBe("ロールを選択してください");
  });
});

describe("user labels", () => {
  const organizations: OrganizationOption[] = [
    { id: "org-1", kind: "department", name: "総務", memberUserIds: ["user-1"], viewerUserIds: [] },
    { id: "org-2", kind: "client", name: "株式会社A", memberUserIds: [], viewerUserIds: ["user-1"] },
  ];
  const roles: RoleOption[] = [{ id: "role-1", name: "職員", scopes: ["consultation"] }];
  const user: UserRecord = { id: "user-1", name: "架空太郎", email: "staff@example.com", fixedRole: "Owner", roleIds: ["role-1"] };

  it("lists only the departments the user belongs to", () => {
    expect(organizationNamesOfUser("user-1", organizations)).toEqual(["総務"]);
    expect(organizationNamesOfUser("user-2", organizations)).toEqual([]);
  });

  it("lists the fixed role before the custom roles", () => {
    expect(roleNamesOfUser(user, roles)).toEqual(["Owner", "職員"]);
  });
});
