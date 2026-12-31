import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { WebCryptoSsoLoginSecretGenerator } from "./WebCryptoSsoLoginSecretGenerator";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

describe("WebCryptoSsoLoginSecretGenerator", () => {
  it("issues URL-safe secrets and matching SHA-256 digests", async () => {
    const generator = new WebCryptoSsoLoginSecretGenerator();
    const secrets = await generator.issue();
    expect(secrets.state).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(secrets.nonce).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(secrets.codeVerifier).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(secrets.codeChallenge).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(secrets.stateDigest).toBe(await generator.digest(secrets.state));
  });
});
