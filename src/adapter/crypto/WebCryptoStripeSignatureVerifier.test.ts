import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { WebCryptoStripeSignatureVerifier } from "./WebCryptoStripeSignatureVerifier";

const secret = "whsec_test_secret";
const payload = JSON.stringify({ id: "evt_123", type: "invoice.paid" });
const nowUnixSeconds = 1_800_000_000;

const sign = async (timestamp: number, body = payload) => {
  const key = await webcrypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await webcrypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${timestamp}.${body}`));
  return Array.from(new Uint8Array(signature), (value) => value.toString(16).padStart(2, "0")).join("");
};

const verifier = new WebCryptoStripeSignatureVerifier();

describe("WebCryptoStripeSignatureVerifier", () => {
  it("accepts a correctly signed payload", async () => {
    const timestamp = nowUnixSeconds;
    expect(
      await verifier.verify({ payload, signatureHeader: `t=${timestamp},v1=${await sign(timestamp)}`, secret, nowUnixSeconds, toleranceSeconds: 300 }),
    ).toBe(true);
  });

  it("rejects an invalid signature", async () => {
    expect(await verifier.verify({ payload, signatureHeader: `t=${nowUnixSeconds},v1=00`, secret, nowUnixSeconds, toleranceSeconds: 300 })).toBe(false);
  });

  it("rejects a missing signature header", async () => {
    expect(await verifier.verify({ payload, signatureHeader: null, secret, nowUnixSeconds, toleranceSeconds: 300 })).toBe(false);
  });

  it("rejects a timestamp outside the tolerance", async () => {
    const timestamp = nowUnixSeconds - 301;
    expect(
      await verifier.verify({ payload, signatureHeader: `t=${timestamp},v1=${await sign(timestamp)}`, secret, nowUnixSeconds, toleranceSeconds: 300 }),
    ).toBe(false);
  });

  it("accepts a timestamp inside the tolerance", async () => {
    const timestamp = nowUnixSeconds - 300;
    expect(
      await verifier.verify({ payload, signatureHeader: `t=${timestamp},v1=${await sign(timestamp)}`, secret, nowUnixSeconds, toleranceSeconds: 300 }),
    ).toBe(true);
  });

  it("accepts a matching v1 among multiple signatures", async () => {
    const timestamp = nowUnixSeconds;
    expect(
      await verifier.verify({
        payload,
        signatureHeader: `t=${timestamp},v1=00,v1=${await sign(timestamp)},v1=ff`,
        secret,
        nowUnixSeconds,
        toleranceSeconds: 300,
      }),
    ).toBe(true);
  });

  it("rejects a payload changed after signing", async () => {
    const timestamp = nowUnixSeconds;
    expect(
      await verifier.verify({
        payload: `${payload} `,
        signatureHeader: `t=${timestamp},v1=${await sign(timestamp)}`,
        secret,
        nowUnixSeconds,
        toleranceSeconds: 300,
      }),
    ).toBe(false);
  });
});
