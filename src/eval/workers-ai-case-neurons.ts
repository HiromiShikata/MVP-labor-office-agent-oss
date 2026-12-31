export function createWorkersAiCaseNeuronTally(): {
  recordCandidateCall(neurons: number): void;
  recordAnswerCall(neurons: number): void;
  total(): number;
  reset(): void;
} {
  let candidateNeurons = 0;
  let answerNeurons = 0;
  const recordCall = (neurons: number): void => {
    if (!Number.isFinite(neurons) || neurons < 0) throw new RangeError("Neurons must be finite and non-negative");
  };
  return {
    recordCandidateCall(neurons) {
      recordCall(neurons);
      candidateNeurons += neurons;
    },
    recordAnswerCall(neurons) {
      recordCall(neurons);
      answerNeurons += neurons;
    },
    total() {
      return candidateNeurons + answerNeurons;
    },
    reset() {
      candidateNeurons = 0;
      answerNeurons = 0;
    },
  };
}
