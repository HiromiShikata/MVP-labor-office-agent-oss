import { describe, expect, it } from "vitest";
import { checkPasswordPolicy } from "./password-policy";

describe("checkPasswordPolicy", () => {
  it.each([
    ["a".repeat(11), "too_short"],
    ["a".repeat(12), "valid"],
    ["a".repeat(256), "valid"],
    ["a".repeat(257), "too_long"],
  ])("returns %s for the boundary length", (password, outcome) => {
    expect(checkPasswordPolicy(password)).toEqual({ outcome });
  });
});
