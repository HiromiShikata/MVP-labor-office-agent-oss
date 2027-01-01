import { describe, expect, it } from "vitest";
import { isWebScreensEnabled } from "./web-screens-enabled";

describe("isWebScreensEnabled", () => {
  it("enables screens only for the exact string true", () => {
    const cases = [
      { value: "true", expected: true },
      { value: undefined, expected: false },
      { value: "", expected: false },
      { value: "false", expected: false },
      { value: "TRUE", expected: false },
    ];
    for (const { value, expected } of cases) {
      expect(isWebScreensEnabled(value)).toBe(expected);
    }
  });
});
