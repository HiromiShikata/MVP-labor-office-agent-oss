export type AgentRunRecord = {
  id: string;
  consultationId: string | null;
  procedureCaseId: string | null;
  task: string;
  model: string;
  confidence: number | null;
  decision: string;
  createdAt: string;
};
export type AgentRunResponse = { agentRuns: AgentRunRecord[]; total: number };

export function agentRunTargetLabel(run: AgentRunRecord): string {
  return run.procedureCaseId ? "手続き" : "相談";
}

export function agentRunTaskLabel(run: Pick<AgentRunRecord, "task">): string {
  return run.task === "human_edit" ? "社労士の修正" : "AI の回答案";
}

const decisionLabels: Record<string, string> = { auto_answered: "自動回答", needs_review: "要確認", human_edit: "修正済み" };

export function agentRunDecisionLabel(decision: string): string {
  return decisionLabels[decision] ?? decision;
}

export function agentRunModelLabel(run: Pick<AgentRunRecord, "task" | "model">): string {
  if (run.task === "human_edit") return "";
  return run.model.split("/").pop() ?? run.model;
}

export function agentRunConfidenceLabel(run: AgentRunRecord): string {
  return run.confidence === null || run.task === "human_edit" ? "" : `${Math.round(run.confidence * 100)}%`;
}
