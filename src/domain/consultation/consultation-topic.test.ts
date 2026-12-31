import { describe, expect, it } from "vitest";
import { consultationTopics, normalizeConsultationTopic } from "./consultation-topic";

describe("normalizeConsultationTopic", () => {
  it.each([
    ...consultationTopics.map((topic) => ({ value: topic, expected: topic })),
    { value: undefined, expected: "その他" },
    { value: null, expected: "その他" },
    { value: "未定義の分類", expected: "その他" },
    { value: 1, expected: "その他" },
  ])("normalizes $value to $expected", ({ value, expected }) => {
    expect(normalizeConsultationTopic(value)).toBe(expected);
  });
});
