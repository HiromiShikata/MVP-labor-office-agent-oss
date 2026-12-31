import type { AgentRunRepository } from "./adapter-interface/repository/agent-run-repository";

export async function agentRunGet(input: { id: string }, ports: { repository: AgentRunRepository }) {
  const agentRun = await ports.repository.find(input.id);
  return agentRun ? { outcome: "found" as const, agentRun } : { outcome: "not_found" as const };
}
