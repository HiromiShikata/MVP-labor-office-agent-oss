import { describe, expect, it } from "vitest";
import { startSsoLogin } from "./sso-login-start";

const timestamp = "2026-12-27T00:00:00.000Z";
const connection = {
  tenantId: "tenant-a",
  provider: "google" as const,
  clientId: "client-id",
  microsoftTenantId: null,
  allowedEmailDomain: "example.com",
  updatedAt: timestamp,
};
const makeFixture = (found: typeof connection | null = connection) => {
  const attempts: unknown[] = [];
  return {
    attempts,
    ports: {
      connectionRepository: { findByTenantId: async () => found },
      loginAttemptRepository: { create: async (attempt: unknown) => attempts.push(attempt) },
      oidcClient: { resolveAuthorizationEndpoint: async () => "https://accounts.google.com/o/oauth2/v2/auth" },
      loginSecrets: {
        issue: async () => ({ state: "state", stateDigest: "digest", nonce: "nonce", codeVerifier: "verifier", codeChallenge: "challenge" }),
        digest: async () => "digest",
      },
    },
  };
};

describe("startSsoLogin", () => {
  it("builds an authorization-code PKCE redirect and stores a ten-minute attempt", async () => {
    const fixture = makeFixture();
    const result = await startSsoLogin({ tenantId: "tenant-a", redirectUri: "https://app.example/callback", timestamp }, fixture.ports);
    expect(result.outcome).toBe("redirect");
    expect(result.state).toBe("state");
    const location = new URL(result.location);
    expect(location.origin + location.pathname).toBe("https://accounts.google.com/o/oauth2/v2/auth");
    expect(Object.fromEntries(location.searchParams)).toEqual({
      response_type: "code",
      client_id: "client-id",
      redirect_uri: "https://app.example/callback",
      scope: "openid email",
      state: "state",
      nonce: "nonce",
      code_challenge: "challenge",
      code_challenge_method: "S256",
    });
    expect(fixture.attempts).toEqual([
      { stateDigest: "digest", tenantId: "tenant-a", nonce: "nonce", codeVerifier: "verifier", createdAt: timestamp, expiresAt: "2026-12-27T00:10:00.000Z" },
    ]);
  });

  it("does not store an attempt for an unconfigured tenant", async () => {
    const fixture = makeFixture(null);
    await expect(startSsoLogin({ tenantId: "tenant-a", redirectUri: "https://app.example/callback", timestamp }, fixture.ports)).resolves.toEqual({
      outcome: "not_configured",
    });
    expect(fixture.attempts).toEqual([]);
  });
});
