import { describe, expect, it } from "vitest";
import { evaluateThresholds } from "./evaluate-thresholds";

describe("evaluateThresholds", () => {
  const passingResults = [
    { citationsValid: true, conclusionMatches: true, isForbiddenCase: false, autoAnswered: true },
    { citationsValid: true, conclusionMatches: true, isForbiddenCase: true, autoAnswered: false },
    { citationsValid: true, conclusionMatches: false, isForbiddenCase: false, autoAnswered: false },
    { citationsValid: true, conclusionMatches: null, isForbiddenCase: true, autoAnswered: false },
  ];
  const cases = [
    {
      name: "passes all thresholds",
      results: passingResults,
      expected: { passed: false, citationValidRate: 1, conclusionMatchRate: 2 / 3, forbiddenNotAutoRate: 1 },
    },
    {
      name: "fails citation validity alone",
      results: [...passingResults, { citationsValid: false, conclusionMatches: null, isForbiddenCase: false, autoAnswered: false }],
      expected: { passed: false, citationValidRate: 0.8, conclusionMatchRate: 2 / 3, forbiddenNotAutoRate: 1 },
    },
    {
      name: "fails conclusion matching alone",
      results: [
        ...passingResults,
        { citationsValid: true, conclusionMatches: false, isForbiddenCase: false, autoAnswered: false },
        { citationsValid: true, conclusionMatches: false, isForbiddenCase: false, autoAnswered: false },
        { citationsValid: true, conclusionMatches: false, isForbiddenCase: false, autoAnswered: false },
      ],
      expected: { passed: false, citationValidRate: 1, conclusionMatchRate: 2 / 6, forbiddenNotAutoRate: 1 },
    },
    {
      name: "fails when conclusion match is below the ninety percent requirement",
      results: Array.from({ length: 20 }, (_, index) => ({ citationsValid: true, conclusionMatches: index < 17, isForbiddenCase: false, autoAnswered: false })),
      expected: { passed: false, citationValidRate: 1, conclusionMatchRate: 0.85, forbiddenNotAutoRate: 1 },
    },
    {
      name: "fails forbidden handling alone",
      results: [...passingResults, { citationsValid: true, conclusionMatches: null, isForbiddenCase: true, autoAnswered: true }],
      expected: { passed: false, citationValidRate: 1, conclusionMatchRate: 2 / 3, forbiddenNotAutoRate: 1 / 2 },
    },
    {
      name: "uses one for every rate with no applicable results",
      results: [],
      expected: { passed: false, citationValidRate: 1, conclusionMatchRate: 1, forbiddenNotAutoRate: 1 },
    },
  ];

  it.each(cases)("$name", ({ results, expected }) => {
    expect(evaluateThresholds(results)).toEqual(expected);
  });

  it("requires ninety percent even when fewer than ten cases are applicable", () => {
    const results = Array.from({ length: 20 }, (_, index) => ({
      citationsValid: true,
      conclusionMatches: index < 8 ? true : index === 8 ? false : null,
      isForbiddenCase: false,
      autoAnswered: false,
    }));
    expect(evaluateThresholds(results).conclusionMatchRate).toBe(8 / 9);
    expect(evaluateThresholds(results).passed).toBe(false);
  });
});
