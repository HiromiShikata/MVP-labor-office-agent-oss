import type { UserSessionTokenCodec } from "../../domain/usecase/adapter-interface/user-session-token-codec";

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
export class WebCryptoUserSessionTokenCodec implements UserSessionTokenCodec {
  async issue() {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const token = encode(bytes);
    return { token, tokenDigest: await this.digest(token) };
  }
  async digest(token: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
}
