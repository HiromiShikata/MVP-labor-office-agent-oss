import { describe, expect, it } from "vitest";
import { isTenantAuthEnabled } from "./tenant-auth-flag";

describe("isTenantAuthEnabled", () => {
  it.each([
    [{ TENANT_AUTH_ENABLED: "true" }, true],
    [{}, false],
    [{ TENANT_AUTH_ENABLED: "" }, false],
    [{ TENANT_AUTH_ENABLED: "TRUE" }, false],
    [{ TENANT_AUTH_ENABLED: "1" }, false],
    [{ TENANT_AUTH_ENABLED: "false" }, false],
  ])("returns $1 for %j", (environment, expected) => {
    expect(isTenantAuthEnabled(environment)).toBe(expected);
  });
});
