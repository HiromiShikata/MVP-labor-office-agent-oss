import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationAnswer, ConsultationAnswerGenerator, EvidenceForAnswer } from "../../domain/consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt, parseConsultationAnswerText } from "../../domain/consultation/consultation-answer-prompt";
import { readWorkersAiChatOutput, workersAiChatRequest } from "./workers-ai-chat";

export type WorkersAiBinding = { run(model: string, input: unknown): Promise<unknown> };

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
    const result = await this.ai.run(this.model, workersAiChatRequest({ model: this.model, prompt, maxOutputTokens: CONSULTATION_MAX_OUTPUT_TOKENS }));
    const output = readWorkersAiChatOutput(result);
    const tokenCounts = { inputTokens: output.inputTokens, outputTokens: output.outputTokens };
    if (output.text === undefined) {
      throw new ModelCallFailure("Workers AI response has no generated text", tokenCounts.inputTokens, tokenCounts.outputTokens);
    }
    try {
      const parsed = parseConsultationAnswerText(output.text);
      if (parsed.body.trim() === "") throw new SyntaxError("Consultation answer body is empty");
      return { ...parsed, model: this.model, ...tokenCounts };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ModelCallFailure(message, tokenCounts.inputTokens, tokenCounts.outputTokens);
    }
  }
}
