import type { OidcClient, OidcCodeExchangeInput, OidcVerifiedIdentity } from "../../domain/usecase/adapter-interface/oidc-client";

type Discovery = { token_endpoint?: string; authorization_endpoint?: string; jwks_uri?: string };
type Jwk = JsonWebKey & { kid?: string; alg?: string; use?: string };
const decodePart = (value: string): unknown =>
  JSON.parse(
    new TextDecoder().decode(
      Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4)), (character) => character.charCodeAt(0)),
    ),
  );
const decodeBytes = (value: string) =>
  Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - (value.length % 4)) % 4)), (character) => character.charCodeAt(0));
export class FetchOidcClient implements OidcClient {
  constructor(
    private readonly fetchFunction: (input: string, init?: RequestInit) => Promise<Response> = (input: string, init?: RequestInit) =>
      globalThis.fetch(input, init),
  ) {}
  async resolveAuthorizationEndpoint(issuer: string) {
    const response = await this.fetchFunction(`${issuer}/.well-known/openid-configuration`);
    if (!response.ok) throw new Error("OIDC discovery failed");
    const discovery = (await response.json()) as Discovery;
    if (!discovery.authorization_endpoint) throw new Error("OIDC authorization endpoint missing");
    return discovery.authorization_endpoint;
  }
  async exchangeCode(input: OidcCodeExchangeInput): Promise<import("../../domain/usecase/adapter-interface/oidc-client").OidcCodeExchangeResult> {
    const discoveryResponse = await this.fetchFunction(`${input.issuer}/.well-known/openid-configuration`);
    if (!discoveryResponse.ok) {
      console.error(`sso id_token rejected token_request_failed discovery status ${discoveryResponse.status} ${discoveryResponse.statusText}`);
      return { outcome: "rejected", reason: "token_request_failed" as const };
    }
    const discovery = (await discoveryResponse.json()) as Discovery;
    if (!discovery.token_endpoint || !discovery.jwks_uri) {
      console.error("sso id_token rejected token_request_failed discovery document missing token_endpoint or jwks_uri");
      return { outcome: "rejected", reason: "token_request_failed" as const };
    }
    const tokenResponse = await this.fetchFunction(discovery.token_endpoint, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        client_id: input.clientId,
        client_secret: input.clientSecret,
        redirect_uri: input.redirectUri,
        code: input.code,
        code_verifier: input.codeVerifier,
      }).toString(),
    });
    if (!tokenResponse.ok) {
      console.error(`sso id_token rejected token_request_failed token status ${tokenResponse.status} ${tokenResponse.statusText}`);
      return { outcome: "rejected", reason: "token_request_failed" as const };
    }
    const token = (await tokenResponse.json()) as { id_token?: string };
    if (!token.id_token) {
      console.error("sso id_token rejected invalid_id_token id_token missing");
      return { outcome: "rejected", reason: "invalid_id_token" as const };
    }
    let jwksResponse: Response;
    try {
      jwksResponse = await this.fetchFunction(discovery.jwks_uri);
    } catch (error) {
      console.error(`sso jwks request failed: token_request_failed ${String(error)}`);
      return { outcome: "rejected", reason: "token_request_failed" as const };
    }
    if (!jwksResponse.ok) {
      console.error(`sso jwks request failed: token_request_failed ${jwksResponse.status}`);
      return { outcome: "rejected", reason: "token_request_failed" as const };
    }
    const verified = await this.verifyIdToken(token.id_token, input, jwksResponse);
    return verified;
  }
  private async verifyIdToken(
    token: string,
    input: OidcCodeExchangeInput,
    jwksResponse: Response,
  ): Promise<{ outcome: "verified"; identity: OidcVerifiedIdentity } | { outcome: "rejected"; reason: "invalid_id_token" }> {
    try {
      const parts = token.split(".");
      if (parts.length !== 3) throw new Error();
      const header = decodePart(parts[0]) as { alg?: string; kid?: string };
      const claims = decodePart(parts[1]) as {
        iss?: string;
        aud?: string | string[];
        nonce?: string;
        exp?: number;
        sub?: string;
        email?: string;
        email_verified?: boolean;
      };
      if (
        header.alg !== "RS256" ||
        claims.iss !== input.issuer ||
        !(Array.isArray(claims.aud) ? claims.aud : [claims.aud]).includes(input.clientId) ||
        claims.nonce !== input.expectedNonce ||
        typeof claims.exp !== "number" ||
        claims.exp <= input.nowSeconds ||
        typeof claims.sub !== "string" ||
        !claims.sub
      )
        throw new Error();
      const jwks = (await jwksResponse.json()) as { keys?: Jwk[] };
      const jwk = jwks.keys?.find((key) => key.kid === header.kid && key.kty === "RSA" && (!key.alg || key.alg === "RS256") && (!key.use || key.use === "sig"));
      if (!jwk) throw new Error();
      const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
      if (!(await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decodeBytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))))
        throw new Error();
      return {
        outcome: "verified",
        identity: { issuer: claims.iss, subject: claims.sub, email: claims.email ?? null, emailVerified: claims.email_verified ?? null },
      };
    } catch (error) {
      console.error(`sso id_token rejected invalid_id_token ${String(error)}`);
      return { outcome: "rejected", reason: "invalid_id_token" };
    }
  }
}
