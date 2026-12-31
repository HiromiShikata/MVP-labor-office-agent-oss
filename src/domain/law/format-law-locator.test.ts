import { describe, expect, it } from "vitest";
import { formatLawLocator } from "./format-law-locator";

describe("formatLawLocator", () => {
  const cases = [
    { name: "formats a plain article", input: { articleNumber: "24", paragraphNumber: "1" }, expected: "第24条" },
    { name: "formats a plain article paragraph", input: { articleNumber: "24", paragraphNumber: "3" }, expected: "第24条第3項" },
    { name: "formats a branch article", input: { articleNumber: "24_3", paragraphNumber: "1" }, expected: "第24条の3" },
    { name: "formats a branch article paragraph", input: { articleNumber: "24_3", paragraphNumber: "3" }, expected: "第24条の3第3項" },
    { name: "formats a nested branch article", input: { articleNumber: "24_3_2", paragraphNumber: "1" }, expected: "第24条の3の2" },
    { name: "formats article one paragraph two", input: { articleNumber: "1", paragraphNumber: "2" }, expected: "第1条第2項" },
    { name: "formats article 136", input: { articleNumber: "136", paragraphNumber: "1" }, expected: "第136条" },
  ];

  it.each(cases)("$name", ({ input, expected }) => {
    expect(formatLawLocator(input)).toBe(expected);
  });
});
