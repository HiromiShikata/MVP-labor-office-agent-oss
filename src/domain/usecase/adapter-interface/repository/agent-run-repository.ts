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

export type AgentRunRepository = {
  list(criteria: {
    consultationId: string | null;
    limit: number;
    offset: number;
    clientIds?: readonly string[];
  }): Promise<{ records: AgentRunRecord[]; total: number }>;
  find(id: string): Promise<AgentRunRecord | null>;
};
