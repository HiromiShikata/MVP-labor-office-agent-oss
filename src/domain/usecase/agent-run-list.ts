import type { AgentRunRepository } from "./adapter-interface/repository/agent-run-repository";

export function agentRunList(
  input: { consultationId: string | null; limit: number; offset: number; clientIds?: readonly string[] },
  ports: { repository: AgentRunRepository },
) {
  return ports.repository.list(input).then((result) => ({
    outcome: "success" as const,
    agentRuns: result.records,
    total: result.total,
  }));
}
