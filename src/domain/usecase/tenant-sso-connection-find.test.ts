import { describe, expect, it } from "vitest";
import type { PermissionScope } from "../role/permission-scope";
import type { User } from "../user/user";
import { findTenantSsoConnection } from "./tenant-sso-connection-find";

const timestamp = "2026-12-27T00:00:00.000Z";
const owner: User = { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: timestamp };
const stored = {
  tenantId: "tenant-a",
  provider: "google" as const,
  clientId: "client-id",
  microsoftTenantId: null,
  allowedEmailDomain: "example.com",
  updatedAt: timestamp,
};
const makeInput = (actor: User, grantedScopes: readonly PermissionScope[] = []) => ({ actor, tenantId: "tenant-a", grantedScopes });

describe("findTenantSsoConnection", () => {
  it.each([
    [owner, stored, { outcome: "found", connection: stored }, []],
    [owner, null, { outcome: "not_configured" }, []],
    [{ ...owner, role: "SuperAdmin" as const, tenantId: null }, stored, { outcome: "forbidden" }, []],
    [{ ...owner, role: null }, stored, { outcome: "forbidden" }, []],
    [{ ...owner, tenantId: "tenant-b" }, stored, { outcome: "forbidden" }, []],
  ] satisfies [User, typeof stored | null, { outcome: string; connection?: typeof stored }, readonly PermissionScope[]][])(
    "returns the authorization and configuration result",
    async (actor, found, expected, grantedScopes) => {
      const repository = { findByTenantId: async () => found };
      await expect(findTenantSsoConnection(makeInput(actor, grantedScopes), { connectionRepository: repository })).resolves.toEqual(expected);
    },
  );

  it("finds a same-tenant null-role actor's connection with the user-and-role scope", async () => {
    const actor = { ...owner, role: null };
    const repository = { findByTenantId: async () => stored };
    await expect(findTenantSsoConnection(makeInput(actor, ["user-and-role"]), { connectionRepository: repository })).resolves.toEqual({
      outcome: "found",
      connection: stored,
    });
  });
});
