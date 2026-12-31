import { describe, expect, it } from "vitest";
import { summarizeJudgeValidation } from "./judge-validation";

describe("summarizeJudgeValidation", () => {
  it.each([
    {
      name: "passes when every expected and reversed judgment is correct",
      results: [
        { id: "a", expectedJudgedMatch: true, reversedJudgedMatch: false },
        { id: "b", expectedJudgedMatch: true, reversedJudgedMatch: false },
      ],
      expected: { total: 2, expectedJudgedMatchCount: 2, reversedJudgedMatchCount: 0, passed: true },
    },
    {
      name: "fails when an expected judgment is false",
      results: [{ id: "a", expectedJudgedMatch: false, reversedJudgedMatch: false }],
      expected: { total: 1, expectedJudgedMatchCount: 0, reversedJudgedMatchCount: 0, passed: false },
    },
    {
      name: "fails when a reversed judgment is true",
      results: [{ id: "a", expectedJudgedMatch: true, reversedJudgedMatch: true }],
      expected: { total: 1, expectedJudgedMatchCount: 1, reversedJudgedMatchCount: 1, passed: false },
    },
    {
      name: "fails for an empty result set",
      results: [],
      expected: { total: 0, expectedJudgedMatchCount: 0, reversedJudgedMatchCount: 0, passed: false },
    },
  ])("$name", ({ results, expected }) => {
    expect(summarizeJudgeValidation(results)).toEqual(expected);
  });
});
