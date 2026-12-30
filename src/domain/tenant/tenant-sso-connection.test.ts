import { describe, expect, it } from "vitest";
import { ssoIssuer } from "./tenant-sso-connection";

describe("ssoIssuer", () => {
  it.each([
    [{ provider: "google" as const, microsoftTenantId: null }, "https://accounts.google.com"],
    [{ provider: "microsoft" as const, microsoftTenantId: "directory-id" }, "https://login.microsoftonline.com/directory-id/v2.0"],
  ])("returns the provider issuer", (connection, expected) => {
    expect(ssoIssuer(connection)).toBe(expected);
  });

  it("rejects Microsoft without a tenant id", () => {
    expect(() => ssoIssuer({ provider: "microsoft", microsoftTenantId: null })).toThrow();
  });
});
