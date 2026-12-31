import { describe, expect, it } from "vitest";
import { isPermissionScope, PERMISSION_SCOPES } from "./permission-scope";

describe("permission scopes", () => {
  it("defines the eight business scopes in contract order", () => {
    expect(PERMISSION_SCOPES).toEqual([
      "consultation",
      "procedure",
      "grant",
      "client",
      "user-and-role",
      "subscription-and-billing",
      "audit-log-view",
      "organization",
    ]);
  });

  it.each([
    ["consultation", true],
    ["procedure", true],
    ["audit-log-view", true],
    ["unknown", false],
    ["", false],
  ])("recognizes %s as %s", (value, expected) => {
    expect(isPermissionScope(value)).toBe(expected);
  });
});
