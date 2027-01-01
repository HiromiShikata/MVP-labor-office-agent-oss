import { pbkdf2, randomBytes } from "node:crypto";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { pbkdf2DerivationsComputed } from "./pbkdf2-derivation-cache.setup";

const pbkdf2Async = promisify(pbkdf2);
const randomSalt = (): Uint8Array<ArrayBuffer> => Uint8Array.from(randomBytes(16));

const derive = async (password: string, salt: Uint8Array<ArrayBuffer>, iterations = 1000, hash = "SHA-256", length = 256) => {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations, hash }, key, length));
};

describe("PBKDF2 derivation cache in test files", () => {
  it("computes a repeated input once and returns the same bytes as a real PBKDF2 run", async () => {
    const salt = randomSalt();
    const before = pbkdf2DerivationsComputed();
    const first = await derive("password", salt);
    const second = await derive("password", salt);
    expect(pbkdf2DerivationsComputed() - before).toBe(1);
    expect(second).toEqual(first);
    const reference = await pbkdf2Async("password", salt, 1000, 32, "sha256");
    expect(Buffer.from(first).equals(reference)).toBe(true);
  });

  it.each([
    ["other password", "SHA-256", 1000, 256],
    ["password", "SHA-384", 1000, 256],
    ["password", "SHA-256", 1001, 256],
    ["password", "SHA-256", 1000, 128],
  ])("recomputes when the input differs (password %j, hash %s, iterations %i, length %i)", async (password, hash, iterations, length) => {
    const salt = randomSalt();
    await derive("password", salt);
    const before = pbkdf2DerivationsComputed();
    await derive(password, salt, iterations, hash, length);
    expect(pbkdf2DerivationsComputed() - before).toBe(1);
  });

  it("recomputes when only the salt differs", async () => {
    const before = pbkdf2DerivationsComputed();
    await derive("password", randomSalt());
    await derive("password", randomSalt());
    expect(pbkdf2DerivationsComputed() - before).toBe(2);
  });

  it("hands out a copy, so a caller that changes its bytes does not change the cached value", async () => {
    const salt = randomSalt();
    const first = await derive("password", salt);
    const original = Uint8Array.from(first);
    first.fill(0);
    await expect(derive("password", salt)).resolves.toEqual(original);
  });
});
