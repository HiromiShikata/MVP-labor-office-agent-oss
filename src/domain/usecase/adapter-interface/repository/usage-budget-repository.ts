export interface UsageBudgetRepository {
  findUsedNeurons(day: string): Promise<number>;
  recordUsedNeurons(day: string, neurons: number): Promise<void>;
  reserveNeurons(day: string, neurons: number, limit: number): Promise<boolean>;
  findUsedAnthropicMicroUsd(day: string): Promise<number>;
  recordUsedAnthropicMicroUsd(day: string, microUsd: number): Promise<void>;
}
