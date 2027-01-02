import { describe, expect, it } from "vitest";
import { matchTotpCode } from "./totp-window";

const secret = new TextEncoder().encode("12345678901234567890");
const fakeCode = async (_secret: Uint8Array, unixSeconds: number) => String(unixSeconds);
const match = async (codeStep: number, currentStep: number, lastUsedStep: number | null) =>
  matchTotpCode({
    secret,
    code: await fakeCode(secret, codeStep * 30),
    currentStep,
    lastUsedStep,
    computeCode: fakeCode,
  });

describe("TOTP acceptance window", () => {
  it.each([
    [-1, true],
    [0, true],
    [1, true],
    [-2, false],
    [2, false],
  ])("accepts only the adjacent step %s", async (stepOffset, accepted) => {
    await expect(match(100 + stepOffset, 100, null)).resolves.toEqual(accepted ? { matchedStep: 100 + stepOffset } : null);
  });

  it.each([
    { codeStep: 101, currentStep: 101, lastUsedStep: 100, matchedStep: 101 },
    { codeStep: 100, currentStep: 101, lastUsedStep: 99, matchedStep: 100 },
    { codeStep: 102, currentStep: 101, lastUsedStep: 101, matchedStep: 102 },
    { codeStep: 100, currentStep: 100, lastUsedStep: 3, matchedStep: 100 },
    { codeStep: 100, currentStep: 100, lastUsedStep: 100, matchedStep: null },
    { codeStep: 100, currentStep: 100, lastUsedStep: 101, matchedStep: null },
    { codeStep: 100, currentStep: 101, lastUsedStep: 100, matchedStep: null },
  ])("matches step $codeStep at step $currentStep after step $lastUsedStep as $matchedStep", async ({ codeStep, currentStep, lastUsedStep, matchedStep }) => {
    await expect(match(codeStep, currentStep, lastUsedStep)).resolves.toEqual(matchedStep === null ? null : { matchedStep });
  });

  it("makes the same code unusable after its step is recorded", async () => {
    await expect(match(100, 100, null)).resolves.toEqual({ matchedStep: 100 });
    await expect(match(100, 100, 100)).resolves.toBeNull();
  });

  it("derives the expected codes through the supplied computer", async () => {
    await expect(
      matchTotpCode({
        secret,
        code: "3000",
        currentStep: 100,
        lastUsedStep: null,
        computeCode: async (_secret, unixSeconds) => String(unixSeconds),
      }),
    ).resolves.toEqual({ matchedStep: 100 });
  });
});
