export type EvidenceForAnswer = { id: string; title: string; locator: string | null; sourceUrl?: string; body: string };
export type ConsultationAnswer = {
  body: string;
  topic?: string;
  confidence: number;
  citedEvidenceIds: string[];
  hasContradiction: boolean;
  forbiddenCategories?: string[];
  singleClearArticle?: boolean;
  inputTokens?: number;
  outputTokens?: number;
  model?: string;
};
export interface ConsultationAnswerGenerator {
  readonly model?: string;
  generate(input: { subject: string; body: string; evidence: EvidenceForAnswer[] }): Promise<ConsultationAnswer>;
}
