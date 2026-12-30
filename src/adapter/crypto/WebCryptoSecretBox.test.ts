import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { WebCryptoSecretBox } from "./WebCryptoSecretBox";

Object.defineProperty(globalThis, "crypto", { value: webcrypto, configurable: true });

describe("WebCryptoSecretBox", () => {
  it("seals and opens plaintext while rejecting tampering", async () => {
    const box = await WebCryptoSecretBox.fromBase64Key("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=");
    const ciphertext = await box.seal("client-secret");
    expect(ciphertext).not.toBe("client-secret");
    await expect(box.open(ciphertext)).resolves.toBe("client-secret");
    const bytes = Uint8Array.from(Buffer.from(ciphertext, "base64"));
    bytes[bytes.length - 1] ^= 1;
    await expect(box.open(Buffer.from(bytes).toString("base64"))).rejects.toThrow();
  });

  it.each(["", "AQ==", "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=="])("rejects a key that is not 32 bytes", async (key) => {
    await expect(WebCryptoSecretBox.fromBase64Key(key)).rejects.toThrow();
  });
});
