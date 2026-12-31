import { webcrypto } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { WebCryptoPasswordHasher } from "./WebCryptoPasswordHasher";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

describe("WebCryptoPasswordHasher", () => {
  it("hashes and verifies PBKDF2 password records", async () => {
    const hasher = new WebCryptoPasswordHasher();
    const firstHash = await hasher.hash("correct horse battery staple");
    const secondHash = await hasher.hash("correct horse battery staple");
    expect(firstHash).toMatch(/^pbkdf2-sha256\$100000\$[A-Za-z0-9_-]+\$[A-Za-z0-9_-]+$/);
    expect(await hasher.verify("correct horse battery staple", firstHash)).toBe(true);
    expect(await hasher.verify("wrong", firstHash)).toBe(false);
    expect(secondHash).not.toBe(firstHash);
  });

  it.each([null, "garbage", "pbkdf2-sha256$not-a-number$salt$key"])("rejects malformed or absent hashes", async (encodedHash) => {
    await expect(new WebCryptoPasswordHasher().verify("password", encodedHash)).resolves.toBe(false);
  });

  it("performs PBKDF2 work when the password hash is absent", async () => {
    const deriveBitsSpy = vi.spyOn(globalThis.crypto.subtle, "deriveBits");

    try {
      await expect(new WebCryptoPasswordHasher().verify("some password", null)).resolves.toBe(false);
      expect(deriveBitsSpy).toHaveBeenCalledTimes(1);
      expect(deriveBitsSpy).toHaveBeenCalledWith(
        expect.objectContaining({ name: "PBKDF2", iterations: 100000, hash: "SHA-256" }),
        expect.anything(),
        expect.any(Number),
      );
    } finally {
      deriveBitsSpy.mockRestore();
    }
  });
});
