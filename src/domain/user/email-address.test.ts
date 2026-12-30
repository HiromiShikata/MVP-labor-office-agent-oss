import { describe, expect, it } from "vitest";
import { parseEmailAddress } from "./email-address";

describe("parseEmailAddress", () => {
  it.each([
    [" Alice@Example.COM ", { outcome: "valid", email: "alice@example.com" }],
    ["a.b+tag@sub.example.jp", { outcome: "valid", email: "a.b+tag@sub.example.jp" }],
    ["alice@example", { outcome: "invalid" }],
    ["alice@@example.com", { outcome: "invalid" }],
    ["@example.com", { outcome: "invalid" }],
    ["alice@.com", { outcome: "invalid" }],
    ["alice @example.com", { outcome: "invalid" }],
    [" alice@example.com ", { outcome: "valid", email: "alice@example.com" }],
    [`${"a".repeat(245)}@x.com`, { outcome: "invalid" }],
  ])("parses %j", (input, expected) => {
    expect(parseEmailAddress(input)).toEqual(expected);
  });
});
