import { describe, expect, it } from "vitest";
import { emptyWorkersAiEvalLedger, planNextWorkersAiCase, recordWorkersAiEvalCase, reservedNeuronsForWorkersAiCase } from "./workers-ai-eval-run-plan";

const todayUtc = "2026-12-22";
const estimateNeuronsForCase = () => 700;

describe("Workers AI evaluation run plan", () => {
  it("runs the first uncompleted case when the daily budget allows it", () => {
    const ledger = emptyWorkersAiEvalLedger<{ score: number }>(todayUtc);
    expect(planNextWorkersAiCase({ ledger, caseIds: ["c1", "c2"], todayUtc, estimateNeuronsForCase })).toEqual({
      kind: "run",
      caseId: "c1",
      estimatedNeurons: 700,
      usedNeurons: 0,
    });
  });

  it("stops before the next case when the daily budget would be exceeded", () => {
    const ledger = { ...emptyWorkersAiEvalLedger<{ score: number }>(todayUtc), usedNeurons: 8500 };
    expect(planNextWorkersAiCase({ ledger, caseIds: ["c1", "c2", "c3"], todayUtc, estimateNeuronsForCase })).toEqual({
      kind: "stop",
      nextCaseId: "c1",
      estimatedNeurons: 700,
      usedNeurons: 8500,
      remainingCaseIds: ["c1", "c2", "c3"],
    });
  });

  it.each([
    [0, 0],
    [700, 1400],
    [1, 2],
  ])("reserves two Workers AI calls for a per-call estimate of %i neurons", (perCallEstimate, expectedReservedNeurons) => {
    expect(reservedNeuronsForWorkersAiCase(perCallEstimate)).toBe(expectedReservedNeurons);
  });

  it("stops when the reserved amount for the next case would exceed the daily budget", () => {
    const ledger = { ...emptyWorkersAiEvalLedger<{ score: number }>(todayUtc), usedNeurons: 7700 };
    expect(planNextWorkersAiCase({ ledger, caseIds: ["c1", "c2"], todayUtc, estimateNeuronsForCase: () => reservedNeuronsForWorkersAiCase(700) })).toEqual({
      kind: "stop",
      nextCaseId: "c1",
      estimatedNeurons: 1400,
      usedNeurons: 7700,
      remainingCaseIds: ["c1", "c2"],
    });
  });

  it("resets used neurons for planning on a new UTC day", () => {
    const ledger = { ...emptyWorkersAiEvalLedger<{ score: number }>("2026-12-21"), usedNeurons: 8500 };
    expect(planNextWorkersAiCase({ ledger, caseIds: ["c1"], todayUtc, estimateNeuronsForCase })).toEqual({
      kind: "run",
      caseId: "c1",
      estimatedNeurons: 700,
      usedNeurons: 0,
    });
  });

  it("skips completed cases and returns done when all cases are completed", () => {
    const initialLedger = emptyWorkersAiEvalLedger<{ score: number }>(todayUtc);
    const ledger = recordWorkersAiEvalCase(initialLedger, { todayUtc, caseId: "c1", record: { score: 1 }, neurons: 700 });
    expect(planNextWorkersAiCase({ ledger, caseIds: ["c1", "c2"], todayUtc, estimateNeuronsForCase })).toEqual({
      kind: "run",
      caseId: "c2",
      estimatedNeurons: 700,
      usedNeurons: 700,
    });
    const completedLedger = recordWorkersAiEvalCase(ledger, { todayUtc, caseId: "c2", record: { score: 2 }, neurons: 700 });
    expect(planNextWorkersAiCase({ ledger: completedLedger, caseIds: ["c1", "c2"], todayUtc, estimateNeuronsForCase })).toEqual({ kind: "done" });
  });

  it("keeps completed records while resetting prior-day usage when recording a case", () => {
    const previousLedger = {
      ...emptyWorkersAiEvalLedger<{ score: number }>("2026-12-21"),
      usedNeurons: 8500,
      completed: { c1: { record: { score: 1 }, neurons: 700 } },
    };
    expect(recordWorkersAiEvalCase(previousLedger, { todayUtc, caseId: "c2", record: { score: 2 }, neurons: 300 })).toEqual({
      utcDate: todayUtc,
      usedNeurons: 300,
      completed: {
        c1: { record: { score: 1 }, neurons: 700 },
        c2: { record: { score: 2 }, neurons: 300 },
      },
    });
  });

  it("adds recorded neurons to same-day usage", () => {
    const ledger = { ...emptyWorkersAiEvalLedger<{ score: number }>(todayUtc), usedNeurons: 8500 };
    expect(recordWorkersAiEvalCase(ledger, { todayUtc, caseId: "c1", record: { score: 1 }, neurons: 300 })).toEqual({
      utcDate: todayUtc,
      usedNeurons: 8800,
      completed: { c1: { record: { score: 1 }, neurons: 300 } },
    });
  });
});
