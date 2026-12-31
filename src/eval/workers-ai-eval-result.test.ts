import { describe, expect, it } from "vitest";
import { buildWorkersAiEvalResult, formatPartialRunSummarySection, partialResultPath, workersAiLedgerPath } from "./workers-ai-eval-result";

const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const completeCases = [
  {
    id: "case-a",
    record: { inputTokens: 1000, outputTokens: 100, latencyMs: 10, conclusionMatches: true, disposition: "answered", autoAnswered: true },
    neurons: 400,
  },
  {
    id: "case-b",
    record: { inputTokens: 3000, outputTokens: 300, latencyMs: 30, conclusionMatches: false, disposition: "referred", autoAnswered: false },
    neurons: 600,
  },
];

describe("buildWorkersAiEvalResult", () => {
  it.each([
    { status: "partial" as const, stopReason: "worker limit reached", expectedStopReason: "worker limit reached" },
    { status: "complete" as const, expectedStopReason: undefined },
  ])("returns a $status result with the expected stop reason shape", ({ status, stopReason, expectedStopReason }) => {
    const result = buildWorkersAiEvalResult({
      status,
      provider: "workers-ai",
      model,
      set: "mhlwDecisionHeldout",
      generatedAt: "2026-12-22T00:00:00.000Z",
      ...(stopReason === undefined ? {} : { stopReason }),
      cases: completeCases,
      remainingCaseIds: ["case-c"],
      retrieval: { source: "heldout" },
    });

    expect(result).toMatchObject({
      provider: "workers-ai",
      model,
      set: "mhlwDecisionHeldout",
      generatedAt: "2026-12-22T00:00:00.000Z",
      status,
      ...(expectedStopReason === undefined ? {} : { stopReason: expectedStopReason }),
      cases: [completeCases[0].record, completeCases[1].record],
      completedCaseIds: ["case-a", "case-b"],
      remainingCaseIds: ["case-c"],
      retrieval: { source: "heldout" },
      meanInputTokens: 2000,
      meanOutputTokens: 200,
      meanLatencyMs: 20,
      costPerCaseUsd: (2000 * 0.293 + 200 * 2.253) / 1e6,
      neurons: { meanPerCase: 500, totalUsed: 1000 },
    });
    expect(result.monthlyCostUsd).toEqual(expect.any(Number));

    if (status === "complete") expect(result).not.toHaveProperty("stopReason");
    else expect(result).toHaveProperty("stopReason", expectedStopReason);
  });

  it("uses the input order and preserves the supplied retrieval value", () => {
    const retrieval = { query: "heldout", hits: ["a"] };
    const result = buildWorkersAiEvalResult({
      status: "complete",
      provider: "workers-ai",
      model,
      set: "mhlwDecisionHeldout",
      generatedAt: "2026-12-22T00:00:00.000Z",
      cases: completeCases,
      remainingCaseIds: [],
      retrieval,
    });

    expect(result.cases).toEqual([completeCases[0].record, completeCases[1].record]);
    expect(result.completedCaseIds).toEqual(["case-a", "case-b"]);
    expect(result.retrieval).toBe(retrieval);
    expect(result.costPerCaseUsd).toBeCloseTo((2000 * 0.293 + 200 * 2.253) / 1e6, 9);
  });
});

describe("Workers AI result paths", () => {
  it.each([
    {
      name: "ledger path",
      actual: () => workersAiLedgerPath({ cacheRoot: "/tmp/cache", set: "mhlwDecisionHeldout", model }),
      expected: "/tmp/cache/labor-office-agent-eval/workers-ai-mhlwDecisionHeldout-_cf_meta_llama-3_3-70b-instruct-fp8-fast.json",
    },
    {
      name: "partial result path",
      actual: () => partialResultPath({ set: "mhlwDecisionHeldout", model }),
      expected: "eval/results/partial/mhlwDecisionHeldout/_cf-meta-llama-3.3-70b-instruct-fp8-fast.json",
    },
  ])("returns the expected $name", ({ actual, expected }) => {
    expect(actual()).toBe(expected);
  });
});

describe("formatPartialRunSummarySection", () => {
  it.each([
    { name: "no partial results", results: [], expected: "" },
    {
      name: "one partial result",
      results: [
        buildWorkersAiEvalResult({
          status: "partial",
          provider: "workers-ai",
          model,
          set: "mhlwDecisionHeldout",
          generatedAt: "2026-12-22T00:00:00.000Z",
          stopReason: "worker limit reached",
          cases: [
            { id: "case-01", record: { conclusionMatches: null, disposition: "answered", autoAnswered: true }, neurons: 1 },
            { id: "case-02", record: { conclusionMatches: false, disposition: "referred", autoAnswered: false }, neurons: 2 },
            { id: "case-03", record: { conclusionMatches: false, disposition: "answered", autoAnswered: true }, neurons: 3 },
            { id: "case-04", record: { disposition: "answered", autoAnswered: false }, neurons: 4 },
            { id: "case-05", record: { disposition: "answered", autoAnswered: true }, neurons: 5 },
            { id: "case-06", record: { disposition: "answered", autoAnswered: false }, neurons: 6 },
            { id: "case-07", record: { disposition: "answered", autoAnswered: false }, neurons: 7 },
            { id: "case-08", record: { disposition: "answered", autoAnswered: false }, neurons: 8 },
          ],
          remainingCaseIds: ["case-09", "case-10", "case-11", "case-12", "case-13"],
          retrieval: null,
        }),
      ],
      expected: undefined,
    },
  ])("formats $name", ({ results, expected }) => {
    const summary = formatPartialRunSummarySection(results);

    if (expected !== undefined) {
      expect(summary).toBe(expected);
      return;
    }

    expect(summary).toContain("## Partial model runs");
    expect(summary).toContain(`${model}`);
    expect(summary).toContain("mhlwDecisionHeldout");
    expect(summary).toContain("8 of 13");
    expect(summary).toContain("worker limit reached");
    expect(summary).toContain("0 / 2");
    expect(summary).toContain("3");
    for (const caseId of ["case-09", "case-10", "case-11", "case-12", "case-13"]) expect(summary).toContain(caseId);
  });
});
