import { describe, expect, it } from "vitest";
import type { RoleOperation } from "../../domain/role/role-operation";
import { managementNavigationItems, type NavigationPrincipal, practiceNavigationItems, toNavigationPrincipal, visibleNavigationItems } from "./navigation";

const member = (...operations: RoleOperation[]): NavigationPrincipal => ({
  role: null,
  operations: operations.map((operation) => ({ operation, visibility: "viewable-organizations" })),
});
const practiceKeys = ["consultations", "procedures", "clients", "subsidies", "evidence"];

describe("visibleNavigationItems", () => {
  it.each([
    { name: "SuperAdmin", principal: { role: "SuperAdmin", operations: [] } as NavigationPrincipal, practice: [], management: ["tenants"] },
    {
      name: "Owner",
      principal: { role: "Owner", operations: [] } as NavigationPrincipal,
      practice: practiceKeys,
      management: ["users", "organizations", "roles", "organization-access", "agent-runs", "settings"],
    },
    { name: "consultation viewer", principal: member("consultation-view"), practice: ["consultations", "evidence"], management: [] },
    { name: "user manager", principal: member("user-manage"), practice: [], management: ["users", "organization-access"] },
    { name: "role manager", principal: member("role-manage"), practice: [], management: ["users", "roles"] },
    { name: "organization manager", principal: member("organization-manage"), practice: [], management: ["organizations"] },
    { name: "uploader", principal: member("data-upload"), practice: [], management: [] },
    { name: "AI usage viewer", principal: member("ai-usage-record-view"), practice: [], management: ["agent-runs"] },
    { name: "member without operations", principal: member(), practice: [], management: [] },
  ])("shows $name only the permitted items", ({ principal, practice, management }) => {
    expect(visibleNavigationItems(practiceNavigationItems, principal).map((item) => item.key)).toEqual(practice);
    expect(visibleNavigationItems(managementNavigationItems, principal).map((item) => item.key)).toEqual(management);
  });
});

describe("toNavigationPrincipal", () => {
  it("reads a tenant session and ignores a legacy principal", () => {
    expect(toNavigationPrincipal({ role: "User", operations: [] })).toEqual({ role: null, operations: [] });
    expect(toNavigationPrincipal({ role: "office", clientId: null })).toBeNull();
  });
});
