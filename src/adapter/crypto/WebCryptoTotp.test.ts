import { describe, expect, it } from "vitest";
import { computeTotpCode } from "./WebCryptoTotp";

describe("computeTotpCode", () => {
  it.each([
    [59, "287082"],
    [1111111109, "081804"],
    [1111111111, "050471"],
    [1234567890, "005924"],
    [2000000000, "279037"],
    [20000000000, "353130"],
  ])("computes the RFC 6238 SHA-1 six-digit code at %s", async (unixSeconds, expectedCode) => {
    const secret = new TextEncoder().encode("12345678901234567890");
    await expect(computeTotpCode(secret, unixSeconds)).resolves.toBe(expectedCode);
  });
});
