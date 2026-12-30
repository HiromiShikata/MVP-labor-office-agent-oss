import { isWithinDailyNeuronCeiling } from "../domain/ai/workers-ai-rates";

export type WorkersAiEvalLedger<LedgerRecord> = {
  utcDate: string;
  usedNeurons: number;
  completed: Record<string, { record: LedgerRecord; neurons: number }>;
};

export function emptyWorkersAiEvalLedger<LedgerRecord>(utcDate: string): WorkersAiEvalLedger<LedgerRecord> {
  return { utcDate, usedNeurons: 0, completed: {} };
}

export function reservedNeuronsForWorkersAiCase(perCallEstimate: number): number {
  return perCallEstimate * 2;
}

export function planNextWorkersAiCase<LedgerRecord>(input: {
  ledger: WorkersAiEvalLedger<LedgerRecord>;
  caseIds: string[];
  todayUtc: string;
  estimateNeuronsForCase: (caseId: string) => number;
}):
  | { kind: "run"; caseId: string; estimatedNeurons: number; usedNeurons: number }
  | { kind: "stop"; nextCaseId: string; estimatedNeurons: number; usedNeurons: number; remainingCaseIds: string[] }
  | { kind: "done" } {
  const usedNeurons = input.ledger.utcDate === input.todayUtc ? input.ledger.usedNeurons : 0;
  const remainingCaseIds = input.caseIds.filter((caseId) => !input.ledger.completed[caseId]);
  const nextCaseId = remainingCaseIds[0];
  if (!nextCaseId) return { kind: "done" };
  const estimatedNeurons = input.estimateNeuronsForCase(nextCaseId);
  if (!isWithinDailyNeuronCeiling({ usedNeurons, estimatedNeurons })) return { kind: "stop", nextCaseId, estimatedNeurons, usedNeurons, remainingCaseIds };
  return { kind: "run", caseId: nextCaseId, estimatedNeurons, usedNeurons };
}

export function recordWorkersAiEvalCase<LedgerRecord>(
  ledger: WorkersAiEvalLedger<LedgerRecord>,
  input: { todayUtc: string; caseId: string; record: LedgerRecord; neurons: number },
): WorkersAiEvalLedger<LedgerRecord> {
  return {
    utcDate: input.todayUtc,
    usedNeurons: (ledger.utcDate === input.todayUtc ? ledger.usedNeurons : 0) + input.neurons,
    completed: { ...ledger.completed, [input.caseId]: { record: input.record, neurons: input.neurons } },
  };
}
