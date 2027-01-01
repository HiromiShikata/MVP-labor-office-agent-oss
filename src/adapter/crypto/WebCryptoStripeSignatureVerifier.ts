import type { StripeWebhookSignatureVerifier } from "../../domain/billing/stripe-webhook-signature-verifier";

const SIGNATURE_SCHEME = "v1";

const toHex = (buffer: ArrayBuffer) => Array.from(new Uint8Array(buffer), (value) => value.toString(16).padStart(2, "0")).join("");

const sameText = (left: string, right: string) => {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) difference |= left.charCodeAt(index) ^ right.charCodeAt(index);
  return difference === 0;
};

export class WebCryptoStripeSignatureVerifier implements StripeWebhookSignatureVerifier {
  async verify(input: { payload: string; signatureHeader: string | null; secret: string; nowUnixSeconds: number; toleranceSeconds: number }): Promise<boolean> {
    if (input.signatureHeader === null || input.secret === "") return false;
    const parts = input.signatureHeader.split(",").map((part) => part.split("=", 2) as [string, string]);
    const timestamp = parts.find(([key]) => key === "t")?.[1];
    if (timestamp === undefined || !/^\d+$/.test(timestamp)) return false;
    const signedAt = Number(timestamp);
    if (Math.abs(input.nowUnixSeconds - signedAt) > input.toleranceSeconds) return false;
    const signatures = parts.filter(([key]) => key === SIGNATURE_SCHEME).map(([, value]) => value);
    if (signatures.length === 0) return false;
    const key = await globalThis.crypto.subtle.importKey("raw", new TextEncoder().encode(input.secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    const expected = toHex(await globalThis.crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${input.payload}`)));
    return signatures.some((signature) => sameText(signature, expected));
  }
}
