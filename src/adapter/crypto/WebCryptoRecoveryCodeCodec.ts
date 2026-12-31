import type { RecoveryCodeCodec } from "../../domain/usecase/adapter-interface/recovery-code-codec";

export class WebCryptoRecoveryCodeCodec implements RecoveryCodeCodec {
  async issue() {
    const bytes = new Uint8Array(9);
    crypto.getRandomValues(bytes);
    const code = btoa(String.fromCharCode(...bytes))
      .replaceAll("+", "-")
      .replaceAll("/", "_");
    return { code, codeDigest: await this.digest(code) };
  }
  async digest(code: string) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(code));
    return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  }
}
