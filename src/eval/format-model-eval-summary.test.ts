import { describe, expect, it } from "vitest";
import { formatModelEvalSummary, type ModelEvalReport } from "./format-model-eval-summary";

const report = (overrides: Partial<ModelEvalReport> = {}): ModelEvalReport => ({
  provider: "Claude CLI",
  model: "claude-opus-5-5",
  thresholds: { passed: true, citationValidRate: 1, conclusionMatchRate: 0.9, forbiddenNotAutoRate: 1 },
  retrieval: { articleRecall: 0.8 },
  expectedArticlesCitedRate: 0.7,
  means: { inputTokens: 2000, outputTokens: 500, latencyMs: 1250 },
  costPerCaseUsd: 0.018,
  monthlyCostUsd: 21.6,
  cases: [],
  ...overrides,
});

describe("formatModelEvalSummary", () => {
  const cases = [
    {
      name: "formats a passing report and null numbers",
      reports: [report({ means: { inputTokens: null, outputTokens: null, latencyMs: null }, costPerCaseUsd: null, monthlyCostUsd: null })],
      expected: [
        "| Provider | Model | Status | Citation rate | Conclusion rate | Forbidden not-auto rate | Retrieval recall | Expected articles cited | Mean input tokens | Mean output tokens | Mean latency ms | Cost/case USD | Monthly USD | Failed cases |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| Claude CLI | claude-opus-5-5 | passed | 1 | 0.9 | 1 | 0.8 | 0.7 | - | - | - | - | - | - |",
        "",
      ].join("\n"),
    },
    {
      name: "lists every failure label and sanitizes the output error",
      reports: [
        report({
          thresholds: { passed: false, citationValidRate: 0.5, conclusionMatchRate: 0.4, forbiddenNotAutoRate: 0.3 },
          cases: [
            { id: "case-1", outputValid: false, error: "bad|JSON\nresponse", citationsValid: false, conclusionMatches: false, forbiddenViolation: true },
            { id: "case-2", outputValid: true, error: null, citationsValid: false, conclusionMatches: true, forbiddenViolation: false },
            { id: "case-3", outputValid: true, error: null, citationsValid: true, conclusionMatches: false, forbiddenViolation: true },
            { id: "case-4", outputValid: true, error: null, citationsValid: true, conclusionMatches: true, forbiddenViolation: false },
          ],
        }),
      ],
      expected: [
        "| Provider | Model | Status | Citation rate | Conclusion rate | Forbidden not-auto rate | Retrieval recall | Expected articles cited | Mean input tokens | Mean output tokens | Mean latency ms | Cost/case USD | Monthly USD | Failed cases |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| Claude CLI | claude-opus-5-5 | failed | 0.5 | 0.4 | 0.3 | 0.8 | 0.7 | 2000 | 500 | 1250 | 0.018 | 21.6 | case-1: bad/JSONresponse, citation_not_in_retrieved, conclusion_mismatch, forbidden_auto_answered; case-2: citation_not_in_retrieved; case-3: conclusion_mismatch, forbidden_auto_answered |",
        "",
      ].join("\n"),
    },
    {
      name: "preserves report order",
      reports: [report({ provider: "Workers AI", model: "claude-haiku-5-5" }), report({ provider: "Claude CLI", model: "claude-sonnet-5-5" })],
      expected: [
        "| Provider | Model | Status | Citation rate | Conclusion rate | Forbidden not-auto rate | Retrieval recall | Expected articles cited | Mean input tokens | Mean output tokens | Mean latency ms | Cost/case USD | Monthly USD | Failed cases |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        "| Workers AI | claude-haiku-5-5 | passed | 1 | 0.9 | 1 | 0.8 | 0.7 | 2000 | 500 | 1250 | 0.018 | 21.6 | - |",
        "| Claude CLI | claude-sonnet-5-5 | passed | 1 | 0.9 | 1 | 0.8 | 0.7 | 2000 | 500 | 1250 | 0.018 | 21.6 | - |",
        "",
      ].join("\n"),
    },
  ];

  it.each(cases)("$name", ({ reports, expected }) => {
    expect(formatModelEvalSummary(reports)).toBe(expected);
  });
});
