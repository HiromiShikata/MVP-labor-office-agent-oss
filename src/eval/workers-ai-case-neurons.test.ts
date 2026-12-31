import { describe, expect, it } from "vitest";
import { createWorkersAiCaseNeuronTally } from "./workers-ai-case-neurons";

describe("Workers AI case Neurons tally", () => {
  it("starts with a total of zero", () => {
    const tally = createWorkersAiCaseNeuronTally();

    expect(tally.total()).toBe(0);
  });

  it("adds candidate and answer call Neurons to the total", () => {
    const cases = [
      { candidateNeurons: 700, answerNeurons: 1_400, totalNeurons: 2_100 },
      { candidateNeurons: 1, answerNeurons: 2, totalNeurons: 3 },
      { candidateNeurons: 0, answerNeurons: 0, totalNeurons: 0 },
    ];

    for (const { candidateNeurons, answerNeurons, totalNeurons } of cases) {
      const tally = createWorkersAiCaseNeuronTally();

      tally.recordCandidateCall(candidateNeurons);
      tally.recordAnswerCall(answerNeurons);

      expect(tally.total()).toBe(totalNeurons);
    }
  });

  it("keeps candidate call Neurons when the case fails before the answer call", () => {
    const tally = createWorkersAiCaseNeuronTally();

    tally.recordCandidateCall(700);

    expect(tally.total()).toBe(700);
  });

  it("resets the total and counts later calls from zero", () => {
    const tally = createWorkersAiCaseNeuronTally();

    tally.recordCandidateCall(700);
    tally.recordAnswerCall(1_400);
    tally.reset();
    tally.recordAnswerCall(300);

    expect(tally.total()).toBe(300);
  });

  it("throws RangeError for negative or non-finite call Neurons without changing the total", () => {
    const invalidCases = [
      { method: "recordCandidateCall", neurons: -1 },
      { method: "recordCandidateCall", neurons: Number.POSITIVE_INFINITY },
      { method: "recordCandidateCall", neurons: Number.NEGATIVE_INFINITY },
      { method: "recordCandidateCall", neurons: Number.NaN },
      { method: "recordAnswerCall", neurons: -1 },
      { method: "recordAnswerCall", neurons: Number.POSITIVE_INFINITY },
      { method: "recordAnswerCall", neurons: Number.NEGATIVE_INFINITY },
      { method: "recordAnswerCall", neurons: Number.NaN },
    ] as const;
    const tally = createWorkersAiCaseNeuronTally();

    for (const { method, neurons } of invalidCases) {
      expect(() => tally[method](neurons)).toThrow(RangeError);
      expect(tally.total()).toBe(0);
    }
  });
});
