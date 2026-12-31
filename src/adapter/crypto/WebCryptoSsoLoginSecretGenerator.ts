import type { SsoLoginSecretGenerator } from "../../domain/usecase/adapter-interface/sso-login-secrets";

const encode = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
const digestHex = (bytes: Uint8Array) => [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
export class WebCryptoSsoLoginSecretGenerator implements SsoLoginSecretGenerator {
  async issue() {
    const stateBytes = new Uint8Array(32);
    const nonceBytes = new Uint8Array(32);
    const verifierBytes = new Uint8Array(32);
    crypto.getRandomValues(stateBytes);
    crypto.getRandomValues(nonceBytes);
    crypto.getRandomValues(verifierBytes);
    const state = encode(stateBytes);
    const nonce = encode(nonceBytes);
    const codeVerifier = encode(verifierBytes);
    const codeChallenge = await this.challenge(codeVerifier);
    return { state, stateDigest: await this.digest(state), nonce, codeVerifier, codeChallenge };
  }
  async digest(state: string) {
    return digestHex(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(state))));
  }
  private async challenge(codeVerifier: string) {
    return encode(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier))));
  }
}
