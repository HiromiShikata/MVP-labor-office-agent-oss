import type { SecretBox } from "../../domain/usecase/adapter-interface/secret-box";

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (value: string) => Uint8Array.from(atob(value), (character) => character.charCodeAt(0));
export class WebCryptoSecretBox implements SecretBox {
  private constructor(private readonly key: CryptoKey) {}
  static async fromBase64Key(base64Key: string): Promise<WebCryptoSecretBox> {
    const bytes = decode(base64Key);
    if (bytes.length !== 32) throw new Error("SSO secret key must be 32 bytes");
    const key = await crypto.subtle.importKey("raw", bytes as Uint8Array<ArrayBuffer>, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
    return new WebCryptoSecretBox(key);
  }
  async seal(plaintext: string) {
    const iv = new Uint8Array(12);
    crypto.getRandomValues(iv);
    const ciphertext = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, this.key, new TextEncoder().encode(plaintext)));
    const result = new Uint8Array(iv.length + ciphertext.length);
    result.set(iv);
    result.set(ciphertext, iv.length);
    return encode(result);
  }
  async open(ciphertext: string) {
    const bytes = decode(ciphertext);
    if (bytes.length <= 12) throw new Error("Invalid ciphertext");
    const plaintext = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, this.key, bytes.slice(12));
    return new TextDecoder().decode(plaintext);
  }
}
