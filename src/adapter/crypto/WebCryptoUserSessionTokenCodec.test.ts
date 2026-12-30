import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { WebCryptoUserSessionTokenCodec } from "./WebCryptoUserSessionTokenCodec";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

describe("WebCryptoUserSessionTokenCodec", () => {
  it("issues a 32-byte base64url token and its digest", async () => {
    const codec = new WebCryptoUserSessionTokenCodec();
    const issued = await codec.issue();
    expect(issued.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(issued.tokenDigest).toBe(await codec.digest(issued.token));
    expect(issued.tokenDigest).toMatch(/^[0-9a-f]{64}$/);
  });

  it("produces a stable lowercase SHA-256 digest", async () => {
    const codec = new WebCryptoUserSessionTokenCodec();
    await expect(codec.digest("fixed-token")).resolves.toBe(await codec.digest("fixed-token"));
    await expect(codec.digest("fixed-token")).resolves.toMatch(/^[0-9a-f]{64}$/);
  });
});
