import type { TotpCodeComputer } from "../usecase/adapter-interface/totp-code-computer";
import { TOTP_PERIOD_SECONDS } from "./two-factor";

export async function matchTotpCode(input: {
  secret: Uint8Array;
  code: string;
  currentStep: number;
  lastUsedStep: number | null;
  computeCode: TotpCodeComputer;
}): Promise<{ matchedStep: number } | null> {
  for (const stepOffset of [-1, 0, 1]) {
    const step = input.currentStep + stepOffset;
    if (input.lastUsedStep !== null && step <= input.lastUsedStep) continue;
    if ((await input.computeCode(input.secret, step * TOTP_PERIOD_SECONDS)) === input.code) return { matchedStep: step };
  }
  return null;
}
