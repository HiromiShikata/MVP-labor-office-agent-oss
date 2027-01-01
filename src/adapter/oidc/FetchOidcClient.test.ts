import { webcrypto } from "node:crypto";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { FetchOidcClient } from "./FetchOidcClient";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });
const issuer = "https://issuer.example";
const clientId = "client-id";
const nonce = "nonce";
const nowSeconds = 1_735_689_600;

type JwtClaims = { iss?: string; aud?: string | string[]; nonce?: string; exp?: number; sub?: string };
const baseClaims: JwtClaims = { iss: issuer, aud: clientId, nonce, exp: nowSeconds + 60, sub: "subject" };
const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
let sharedSigningKeyPair: Promise<CryptoKeyPair> | undefined;
const signingKeyPair = () =>
  (sharedSigningKeyPair ??= webcrypto.subtle.generateKey(
    { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" },
    true,
    ["sign", "verify"],
  ) as Promise<CryptoKeyPair>);
const makeFixture = async (claims: JwtClaims = baseClaims, status = 200, jwksKeyOverrides: Record<string, unknown> = {}) => {
  const key = await signingKeyPair();
  const header = encode({ alg: "RS256", kid: "key-1" });
  const payload = encode({ ...claims, email: "owner@example.com", email_verified: true });
  const signature = Buffer.from(await webcrypto.subtle.sign("RSASSA-PKCS1-v1_5", key.privateKey, Buffer.from(`${header}.${payload}`))).toString("base64url");
  const jwk = await webcrypto.subtle.exportKey("jwk", key.publicKey);
  const idToken = `${header}.${payload}.${signature}`;
  const fetchFunction = async (url: string, _init?: RequestInit) => {
    if (url.endsWith("/.well-known/openid-configuration"))
      return new Response(JSON.stringify({ token_endpoint: `${issuer}/token`, authorization_endpoint: `${issuer}/authorize`, jwks_uri: `${issuer}/jwks` }), {
        status: 200,
      });
    if (url.endsWith("/jwks"))
      return new Response(JSON.stringify({ keys: [{ ...jwk, kid: "key-1", alg: "RS256", use: "sig", ...jwksKeyOverrides }] }), { status: 200 });
    return new Response(JSON.stringify({ id_token: idToken }), { status });
  };
  return { fetchFunction, idToken };
};

const input = {
  issuer,
  clientId,
  clientSecret: "secret",
  redirectUri: "https://app/callback",
  code: "code",
  codeVerifier: "verifier",
  expectedNonce: nonce,
  nowSeconds,
};

describe("FetchOidcClient", () => {
  beforeAll(async () => {
    await signingKeyPair();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("exchanges and verifies an RS256 identity token from issuer JWKS", async () => {
    const fixture = await makeFixture();
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    await expect(client.exchangeCode(input)).resolves.toEqual({
      outcome: "verified",
      identity: { issuer, subject: "subject", email: "owner@example.com", emailVerified: true },
    });
  });

  it("verifies an RS256 identity token with an issuer JWKS key without alg", async () => {
    const fixture = await makeFixture(baseClaims, 200, { alg: undefined });
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    await expect(client.exchangeCode(input)).resolves.toEqual({
      outcome: "verified",
      identity: { issuer, subject: "subject", email: "owner@example.com", emailVerified: true },
    });
  });

  it.each([
    ["a different kty", { kty: "EC" }],
    ["a non-matching kid", { kid: "other-key" }],
  ])("rejects an RS256 identity token when the JWKS has %s", async (_name, jwksKeyOverrides) => {
    const fixture = await makeFixture(baseClaims, 200, jwksKeyOverrides);
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "invalid_id_token" });
  });

  it.each([
    ["iss", { iss: "https://other.example" }],
    ["aud", { aud: "other-client" }],
    ["nonce", { nonce: "other-nonce" }],
    ["exp", { exp: nowSeconds }],
  ])("rejects a token with wrong %s", async (_name, claims) => {
    const fixture = await makeFixture({ ...baseClaims, ...claims });
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "invalid_id_token" });
  });

  it("rejects a wrong signature and non-200 token response distinctly", async () => {
    const wrongSignature = await makeFixture();
    const wrongClient = new FetchOidcClient(async (url: string, init?: RequestInit) => {
      const response = await wrongSignature.fetchFunction(url, init);
      if (url.endsWith("/token")) {
        const segments = wrongSignature.idToken.split(".");
        const firstSignatureCharacter = segments[2]?.[0];
        segments[2] = `${firstSignatureCharacter === "A" ? "B" : "A"}${segments[2]?.slice(1)}`;
        return new Response(JSON.stringify({ id_token: segments.join(".") }), { status: 200 });
      }
      return response;
    });
    await expect(wrongClient.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "invalid_id_token" });
    const failed = await makeFixture(baseClaims, 500);
    const failedClient = new FetchOidcClient(failed.fetchFunction as typeof fetch);
    await expect(failedClient.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "token_request_failed" });
  });

  it("logs the discovery response cause for a token request rejection", async () => {
    const fixture = await makeFixture();
    const fetchFunction = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/.well-known/openid-configuration")) return new Response(null, { status: 503, statusText: "discovery unavailable" });
      return fixture.fetchFunction(url, init);
    };
    const client = new FetchOidcClient(fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "token_request_failed" });
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("token_request_failed"));
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("discovery unavailable"));
  });

  it("logs the token response cause for a token request rejection", async () => {
    const fixture = await makeFixture();
    const fetchFunction = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/token")) return new Response(null, { status: 503, statusText: "token endpoint unavailable" });
      return fixture.fetchFunction(url, init);
    };
    const client = new FetchOidcClient(fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "token_request_failed" });
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("token_request_failed"));
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("token endpoint unavailable"));
  });

  it("rejects a JWKS outage as a token request failure and logs its status", async () => {
    const fixture = await makeFixture();
    const fetchFunction = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/jwks")) return new Response(null, { status: 503, statusText: "JWKS endpoint unavailable" });
      return fixture.fetchFunction(url, init);
    };
    const client = new FetchOidcClient(fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "token_request_failed" });
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("token_request_failed"));
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("503"));
  });

  it("logs the signature verification cause for an invalid identity token rejection", async () => {
    const fixture = await makeFixture();
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.spyOn(webcrypto.subtle, "verify").mockRejectedValue(new Error("signature verification failed"));

    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "invalid_id_token" });
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("invalid_id_token"));
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("signature verification failed"));
  });

  it("logs the missing identity token cause for an invalid identity token rejection", async () => {
    const fixture = await makeFixture();
    const fetchFunction = async (url: string, init?: RequestInit) => {
      if (url.endsWith("/token")) return new Response(JSON.stringify({ error: "id_token missing" }), { status: 200 });
      return fixture.fetchFunction(url, init);
    };
    const client = new FetchOidcClient(fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(client.exchangeCode(input)).resolves.toEqual({ outcome: "rejected", reason: "invalid_id_token" });
    expect(errorSpy).toHaveBeenCalledOnce();
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("invalid_id_token"));
    expect(errorSpy.mock.calls[0]?.[0]).toEqual(expect.stringContaining("id_token missing"));
  });

  it("does not log a verified exchange", async () => {
    const fixture = await makeFixture();
    const client = new FetchOidcClient(fixture.fetchFunction as typeof fetch);
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);

    await expect(client.exchangeCode(input)).resolves.toEqual({
      outcome: "verified",
      identity: { issuer, subject: "subject", email: "owner@example.com", emailVerified: true },
    });
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it("binds the default fetch to globalThis in Workers", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = function (this: typeof globalThis) {
      if (this !== globalThis) throw new TypeError("Illegal invocation");
      return Promise.resolve(new Response(JSON.stringify({ authorization_endpoint: `${issuer}/authorize` })));
    } as typeof fetch;

    try {
      const client = new FetchOidcClient();
      await expect(client.resolveAuthorizationEndpoint(issuer)).resolves.toBe(`${issuer}/authorize`);
    } finally {
      globalThis.fetch = originalFetch;
    }
  });
});
