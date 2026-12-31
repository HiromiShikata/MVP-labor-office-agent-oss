import { describe, expect, it } from "vitest";
import type { NavigationPrincipal } from "../navigation/navigation";
import { can } from "./permissions";

const member: NavigationPrincipal = { role: null, operations: [{ operation: "role-manage", visibility: "viewable-organizations" }] };

describe("can", () => {
  it.each([
    { name: "a legacy session", principal: null, visibility: "tenant", allowed: true },
    { name: "an Owner", principal: { role: "Owner", operations: [] } as NavigationPrincipal, visibility: "tenant", allowed: true },
    { name: "a SuperAdmin", principal: { role: "SuperAdmin", operations: [] } as NavigationPrincipal, visibility: "viewable-organizations", allowed: false },
    { name: "a viewable holder asking viewable", principal: member, visibility: "viewable-organizations", allowed: true },
    { name: "a viewable holder asking tenant", principal: member, visibility: "tenant", allowed: false },
    {
      name: "a member without the operation",
      principal: { role: null, operations: [] } as NavigationPrincipal,
      visibility: "viewable-organizations",
      allowed: false,
    },
  ] as const)("answers $allowed for $name", ({ principal, visibility, allowed }) => {
    expect(can(principal, "role-manage", visibility)).toBe(allowed);
  });
});
