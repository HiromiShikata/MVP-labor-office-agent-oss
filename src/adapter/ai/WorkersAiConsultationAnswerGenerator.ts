import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationAnswer, ConsultationAnswerGenerator, EvidenceForAnswer } from "../../domain/consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt, parseConsultationAnswerText } from "../../domain/consultation/consultation-answer-prompt";

export type WorkersAiBinding = { run(model: string, input: unknown): Promise<unknown> };

type WorkersAiUsage = { prompt_tokens?: number; completion_tokens?: number };
type ConsultationTokenCounts = { inputTokens?: number; outputTokens?: number };

function extractConsultationTokenCounts(usage: WorkersAiUsage | undefined): ConsultationTokenCounts {
  return usage === undefined
    ? { inputTokens: undefined, outputTokens: undefined }
    : { inputTokens: usage.prompt_tokens, outputTokens: usage.completion_tokens };
}

export class ModelCallFailure extends Error {
  readonly modelResponded = true;
  constructor(
    message: string,
    readonly inputTokens: number | undefined,
    readonly outputTokens: number | undefined,
  ) {
    super(message);
  }
}

export class WorkersAiConsultationAnswerGenerator implements ConsultationAnswerGenerator {
  constructor(
    private readonly ai: WorkersAiBinding,
    readonly model = WORKERS_AI_CONSULTATION_MODEL,
  ) {}
  async generate(input: { subject: string; body: string; evidence: EvidenceForAnswer[] }): Promise<ConsultationAnswer> {
    const prompt = buildConsultationAnswerPrompt(input);
    const result = (await this.ai.run(this.model, {
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
      response_format: { type: "json_object" },
    })) as { response?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } };
    const responseText = result.response ?? "{}";
    const tokenCounts = extractConsultationTokenCounts(result.usage);
    try {
      return { ...parseConsultationAnswerText(responseText), model: this.model, ...tokenCounts };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ModelCallFailure(message, tokenCounts.inputTokens, tokenCounts.outputTokens);
    }
  }
}
