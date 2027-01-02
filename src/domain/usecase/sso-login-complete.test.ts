import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { USER_SESSION_LIFETIME_SECONDS } from "../user/user-session";
import { completeSsoLogin } from "./sso-login-complete";

const timestamp = "2026-12-27T00:00:00.000Z";
const owner: User = { id: "user-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: timestamp };
const connection = {
  tenantId: "tenant-a",
  provider: "google" as const,
  clientId: "client-id",
  microsoftTenantId: null,
  allowedEmailDomain: "example.com",
  updatedAt: timestamp,
};
const attempt = {
  stateDigest: "digest",
  tenantId: "tenant-a",
  nonce: "nonce",
  codeVerifier: "verifier",
  createdAt: timestamp,
  expiresAt: "2026-12-27T00:10:00.000Z",
};
const makeFixture = (
  identity: Record<string, unknown> | null = { issuer: "https://accounts.google.com", subject: "subject", email: owner.email, emailVerified: true },
  user: User | null = owner,
  suppliedAttempt: typeof attempt | null = attempt,
  provider: "google" | "microsoft" = "google",
) => {
  const sessions: unknown[] = [];
  const audits: unknown[] = [];
  let consumed: typeof attempt | null = suppliedAttempt;
  return {
    sessions,
    audits,
    ports: {
      loginAttemptRepository: {
        consume: async () => {
          const result = consumed;
          consumed = null;
          return result;
        },
      },
      connectionRepository: {
        findByTenantId: async () => ({ ...connection, provider, microsoftTenantId: provider === "microsoft" ? "directory" : null }),
        findClientSecretCiphertextByTenantId: async () => "ciphertext",
      },
      secretBox: { open: async () => "client-secret" },
      oidcClient: {
        exchangeCode: async () =>
          identity ? { outcome: "verified" as const, identity } : { outcome: "rejected" as const, reason: "invalid_id_token" as const },
      },
      loginSecrets: { digest: async () => "digest" },
      userRepository: { findByEmail: async (email: string) => (user && email === user.email ? user : null) },
      sessionRepository: { create: async (session: unknown) => sessions.push(session) },
      sessionTokenCodec: { issue: async () => ({ token: "token", tokenDigest: "token-digest" }) },
      auditEventRepository: { create: async (event: unknown) => audits.push(event) },
      newId: () => "audit-1",
    },
  };
};
const input = { state: "state", bindingState: "state", code: "code", redirectUri: "https://app.example/callback", timestamp };

describe("completeSsoLogin", () => {
  it("authenticates the tenant user and creates a seven-day session and audit event", async () => {
    const fixture = makeFixture();
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toEqual({
      outcome: "authenticated",
      token: "token",
      user: owner,
      expiresAt: "2027-01-03T00:00:00.000Z",
    });
    expect(fixture.sessions).toEqual([{ tokenDigest: "token-digest", userId: owner.id, createdAt: timestamp, expiresAt: "2027-01-03T00:00:00.000Z" }]);
    expect(USER_SESSION_LIFETIME_SECONDS).toBe(604800);
    expect(fixture.audits).toEqual([
      {
        id: "audit-1",
        tenantId: "tenant-a",
        actorUserId: owner.id,
        action: "auth.sso_login",
        targetPath: "/api/auth/sso/callback",
        status: 200,
        occurredAt: timestamp,
      },
    ]);
  });

  it("authenticates a stored user when the IdP email uses uppercase letters", async () => {
    const fixture = makeFixture({
      issuer: "https://accounts.google.com",
      subject: "subject",
      email: "Owner@Example.com",
      emailVerified: true,
    });
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toEqual({
      outcome: "authenticated",
      token: "token",
      user: owner,
      expiresAt: "2027-01-03T00:00:00.000Z",
    });
    expect(fixture.audits).toEqual([
      {
        id: "audit-1",
        tenantId: "tenant-a",
        actorUserId: owner.id,
        action: "auth.sso_login",
        targetPath: "/api/auth/sso/callback",
        status: 200,
        occurredAt: timestamp,
      },
    ]);
  });

  it.each([
    [{ state: null, code: "code" }, "state_invalid"],
    [{ state: "state", code: "code" }, "state_invalid"],
    [{ state: "state", code: null }, "code_missing"],
    [{ state: "state", code: "code" }, "token_rejected"],
  ])("rejects %s", async (values, reason) => {
    const fixture = makeFixture(reason === "token_rejected" ? null : undefined);
    if (reason === "state_invalid") fixture.ports.loginAttemptRepository.consume = async () => null;
    await expect(completeSsoLogin({ ...input, ...values }, fixture.ports)).resolves.toEqual({ outcome: "rejected", reason });
    expect(fixture.sessions).toEqual([]);
    expect(fixture.audits).toEqual([]);
  });

  it.each([
    [{ email: null }, "email_missing"],
    [{ email: owner.email, emailVerified: false }, "email_not_verified"],
    [{ email: "other@other.example", emailVerified: true }, "email_domain_mismatch"],
    [{ email: "missing@example.com", emailVerified: true }, "user_not_found_in_tenant"],
  ])("rejects identity validation failure %s", async (claims, reason) => {
    const fixture = makeFixture(
      { issuer: "https://accounts.google.com", subject: "subject", emailVerified: true, ...claims },
      reason === "user_not_found_in_tenant" ? null : owner,
    );
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toEqual({ outcome: "rejected", reason });
    expect(fixture.sessions).toEqual([]);
    expect(fixture.audits).toEqual([]);
  });
  it("rejects replay of a consumed state", async () => {
    const fixture = makeFixture();
    await completeSsoLogin(input, fixture.ports);
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toEqual({ outcome: "rejected", reason: "state_invalid" });
  });

  it("rejects a callback whose browser binding does not match the state, without consuming the attempt", async () => {
    const fixture = makeFixture();
    await expect(completeSsoLogin({ ...input, bindingState: "other-browser-state" }, fixture.ports)).resolves.toEqual({
      outcome: "rejected",
      reason: "state_invalid",
    });
    expect(fixture.sessions).toEqual([]);
    expect(fixture.audits).toEqual([]);
    const result = await completeSsoLogin(input, fixture.ports);
    expect(result.outcome).toBe("authenticated");
  });

  it("rejects a callback that carries no browser binding, without consuming the attempt", async () => {
    const fixture = makeFixture();
    await expect(completeSsoLogin({ ...input, bindingState: null }, fixture.ports)).resolves.toEqual({
      outcome: "rejected",
      reason: "state_invalid",
    });
    expect(fixture.sessions).toEqual([]);
    const result = await completeSsoLogin(input, fixture.ports);
    expect(result.outcome).toBe("authenticated");
  });

  it("rejects an expired consumed attempt without creating a session", async () => {
    const expiredAttempt = { ...attempt, expiresAt: "2026-12-26T23:59:59.000Z" };
    const fixture = makeFixture(undefined, owner, expiredAttempt);
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toEqual({ outcome: "rejected", reason: "state_expired" });
    expect(fixture.sessions).toEqual([]);
    expect(fixture.audits).toEqual([]);
  });

  it("allows a Microsoft identity without an email_verified claim", async () => {
    const fixture = makeFixture(
      { issuer: "https://login.microsoftonline.com/directory/v2.0", subject: "subject", email: owner.email, emailVerified: null },
      owner,
      attempt,
      "microsoft",
    );
    await expect(completeSsoLogin(input, fixture.ports)).resolves.toMatchObject({ outcome: "authenticated", user: owner });
  });
});
