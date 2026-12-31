import type { PasswordHasher } from "../../domain/usecase/adapter-interface/password-hasher";

const ITERATIONS = 100000;
const FALLBACK_SALT = new Uint8Array(16);
const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const decode = (value: string) => {
  const normalized = value.replaceAll("-", "+").replaceAll("_", "/");
  const paddingLength = (4 - (normalized.length % 4)) % 4;
  return Uint8Array.from(atob(`${normalized}${"=".repeat(paddingLength)}`), (character) => character.charCodeAt(0));
};
export class WebCryptoPasswordHasher implements PasswordHasher {
  async hash(password: string) {
    const salt = new Uint8Array(16);
    crypto.getRandomValues(salt);
    const derived = await this.derive(password, salt);
    return `pbkdf2-sha256$${ITERATIONS}$${encode(salt)}$${encode(new Uint8Array(derived))}`;
  }
  async verify(password: string, encodedHash: string | null) {
    let salt: Uint8Array;
    let expected: Uint8Array;
    try {
      if (typeof encodedHash !== "string") throw new Error();
      const parts = encodedHash.split("$");
      if (parts.length !== 4 || parts[0] !== "pbkdf2-sha256" || parts[1] !== String(ITERATIONS)) throw new Error();
      salt = decode(parts[2]);
      expected = decode(parts[3]);
      if (salt.length !== 16 || expected.length !== 32) throw new Error();
    } catch {
      try {
        await this.derive(password, FALLBACK_SALT);
      } catch {
        return false;
      }
      return false;
    }
    try {
      const actual = new Uint8Array(await this.derive(password, salt));
      let difference = actual.length ^ expected.length;
      for (let index = 0; index < actual.length; index += 1) difference |= actual[index] ^ (expected[index] ?? 0);
      return difference === 0;
    } catch {
      return false;
    }
  }
  private async derive(password: string, salt: Uint8Array) {
    const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), { name: "PBKDF2" }, false, ["deriveBits"]);
    return crypto.subtle.deriveBits({ name: "PBKDF2", salt: salt as Uint8Array<ArrayBuffer>, iterations: ITERATIONS, hash: "SHA-256" }, key, 256);
  }
}
