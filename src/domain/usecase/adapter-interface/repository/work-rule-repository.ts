export type WorkRuleSummary = { id: string; version: string; effectiveOn: string; sourceName: string };

export type WorkRuleRepository = {
  listByClient(clientId: string): Promise<WorkRuleSummary[]>;
};
