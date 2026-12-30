import { describe, expect, it } from "vitest";
import type { PermissionScope } from "../role/permission-scope";
import type { User } from "../user/user";
import { saveTenantSsoConnection } from "./tenant-sso-connection-save";

const timestamp = "2026-12-27T00:00:00.000Z";
const owner: User = { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: timestamp };
const connection = {
  tenantId: "tenant-a",
  provider: "google" as const,
  clientId: "client-id",
  microsoftTenantId: null,
  allowedEmailDomain: "example.com",
  updatedAt: timestamp,
};
const makeInput = (actor: User, grantedScopes: readonly PermissionScope[] = [], overrides: Record<string, unknown> = {}) => ({
  actor,
  tenantId: "tenant-a",
  provider: "google" as const,
  clientId: "id",
  clientSecret: "secret",
  microsoftTenantId: null,
  allowedEmailDomain: "example.com",
  timestamp,
  grantedScopes,
  ...overrides,
});
const makeFixture = (actor: User = owner) => {
  const writes: unknown[] = [];
  const audits: unknown[] = [];
  const fixture = {
    writes,
    audits,
    ports: {
      connectionRepository: {
        findByTenantId: async () => null,
        findClientSecretCiphertextByTenantId: async () => null,
        upsert: async (...values: unknown[]) => writes.push(values),
      },
      secretBox: { seal: async (value: string) => `sealed:${value}`, open: async (value: string) => value },
      auditEventRepository: { create: async (event: unknown) => audits.push(event) },
      newId: () => "audit-1",
    },
    actor,
  };
  return fixture;
};

describe("saveTenantSsoConnection", () => {
  it.each([
    ["SuperAdmin", { ...owner, role: "SuperAdmin" as const, tenantId: null }, []],
    ["null role", { ...owner, role: null }, []],
    ["cross-tenant Owner", { ...owner, tenantId: "tenant-b" }, []],
    ["null role with consultation scope", { ...owner, role: null }, ["consultation"]],
    ["cross-tenant null role with user-and-role scope", { ...owner, role: null, tenantId: "tenant-b" }, ["user-and-role"]],
  ] satisfies [string, User, readonly PermissionScope[]][])("forbids %s without writing", async (_name, actor, grantedScopes) => {
    const fixture = makeFixture(actor);
    await expect(saveTenantSsoConnection(makeInput(actor, grantedScopes), fixture.ports)).resolves.toEqual({ outcome: "forbidden" });
    expect(fixture.writes).toEqual([]);
    expect(fixture.audits).toEqual([]);
  });

  it("saves and audits a same-tenant null-role actor with the user-and-role scope", async () => {
    const actor = { ...owner, role: null };
    const fixture = makeFixture(actor);
    await expect(saveTenantSsoConnection(makeInput(actor, ["user-and-role"]), fixture.ports)).resolves.toEqual({
      outcome: "saved",
      connection: { ...connection, clientId: "id" },
    });
    expect(fixture.writes).toEqual([[{ ...connection, clientId: "id" }, "sealed:secret"]]);
    expect(fixture.audits).toEqual([
      {
        id: "audit-1",
        tenantId: "tenant-a",
        actorUserId: actor.id,
        action: "sso.connection.save",
        targetPath: "/api/tenant/sso-connection",
        status: 200,
        occurredAt: timestamp,
      },
    ]);
  });

  it("trims input, encrypts the secret, and records the save audit event", async () => {
    const fixture = makeFixture();
    await expect(
      saveTenantSsoConnection(
        {
          actor: owner,
          tenantId: "tenant-a",
          provider: "google",
          clientId: " client-id ",
          clientSecret: " secret ",
          microsoftTenantId: null,
          allowedEmailDomain: "EXAMPLE.COM",
          timestamp,
          grantedScopes: [],
        },
        fixture.ports,
      ),
    ).resolves.toEqual({ outcome: "saved", connection });
    expect(fixture.writes).toEqual([[connection, "sealed:secret"]]);
    expect(fixture.audits).toEqual([
      {
        id: "audit-1",
        tenantId: "tenant-a",
        actorUserId: owner.id,
        action: "sso.connection.save",
        targetPath: "/api/tenant/sso-connection",
        status: 200,
        occurredAt: timestamp,
      },
    ]);
  });

  it.each([
    [{ provider: "other" as never, clientId: "id", clientSecret: "secret", microsoftTenantId: null, allowedEmailDomain: "example.com" }, "provider_invalid"],
    [{ provider: "google" as const, clientId: " ", clientSecret: "secret", microsoftTenantId: null, allowedEmailDomain: "example.com" }, "client_id_empty"],
    [{ provider: "google" as const, clientId: "id", clientSecret: " ", microsoftTenantId: null, allowedEmailDomain: "example.com" }, "client_secret_empty"],
    [
      { provider: "microsoft" as const, clientId: "id", clientSecret: "secret", microsoftTenantId: null, allowedEmailDomain: "example.com" },
      "microsoft_tenant_id_required",
    ],
    [
      { provider: "google" as const, clientId: "id", clientSecret: "secret", microsoftTenantId: "directory", allowedEmailDomain: "example.com" },
      "microsoft_tenant_id_not_allowed",
    ],
    [{ provider: "google" as const, clientId: "id", clientSecret: "secret", microsoftTenantId: null, allowedEmailDomain: "localhost" }, "email_domain_invalid"],
  ])("rejects invalid input as %s", async (input, reason) => {
    const fixture = makeFixture();
    await expect(saveTenantSsoConnection(makeInput(owner, [], input), fixture.ports)).resolves.toEqual({
      outcome: "invalid_input",
      reason,
    });
    expect(fixture.writes).toEqual([]);
    expect(fixture.audits).toEqual([]);
  });
});
