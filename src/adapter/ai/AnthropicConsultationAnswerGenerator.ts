import Anthropic from "@anthropic-ai/sdk";
import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationAnswer, ConsultationAnswerGenerator, EvidenceForAnswer } from "../../domain/consultation/consultation-answer-generator";
import { buildConsultationAnswerPrompt, parseConsultationAnswerText } from "../../domain/consultation/consultation-answer-prompt";

type AnthropicMessagesClient = { messages: { create(params: unknown): Promise<unknown> } };
export class AnthropicConsultationAnswerGenerator implements ConsultationAnswerGenerator {
  private readonly client: AnthropicMessagesClient;
  constructor(
    apiKey: string,
    readonly model: string,
    client?: AnthropicMessagesClient,
  ) {
    this.client = client ?? (new Anthropic({ apiKey }) as unknown as AnthropicMessagesClient);
  }
  async generate(input: { subject: string; body: string; evidence: EvidenceForAnswer[] }): Promise<ConsultationAnswer> {
    const prompt = buildConsultationAnswerPrompt(input);
    const result = (await this.client.messages.create({
      model: this.model,
      max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
    })) as { content?: Array<{ type?: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = result.content?.find((block) => block.type === "text")?.text ?? "{}";
    const parsed = parseConsultationAnswerText(text);
    return { ...parsed, model: this.model, inputTokens: result.usage?.input_tokens, outputTokens: result.usage?.output_tokens };
  }
}
