import { convertTokensToNeurons } from "../../domain/ai/ai-daily-budget";
import { promptInputTokenBound } from "../../domain/ai/workers-ai-call-reservation";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import type { ProposedArticle } from "../../domain/consultation/article-proposal";
import { buildArticleProposalPrompt, parseArticleProposalText } from "../../domain/consultation/article-proposal";
import { ArticleProposalFailure } from "./AnthropicArticleProposer";
import type { WorkersAiBinding } from "./WorkersAiConsultationAnswerGenerator";
import { readWorkersAiChatOutput, workersAiChatRequest } from "./workers-ai-chat";

export type WorkersAiArticleGenerator = {
  generate(prompt: { system: string; user: string }): Promise<{ text: string; inputTokens: number; outputTokens: number; neurons: number }>;
};

export type WorkersAiArticleProposal = {
  articles: ProposedArticle[];
  inputTokens: number;
  outputTokens: number;
  neurons: number;
};

export class WorkersAiBindingArticleGenerator implements WorkersAiArticleGenerator {
  constructor(
    private readonly ai: WorkersAiBinding,
    readonly model = WORKERS_AI_CONSULTATION_MODEL,
  ) {}

  async generate(prompt: { system: string; user: string }) {
    const result = await this.ai.run(this.model, workersAiChatRequest({ model: this.model, prompt, maxOutputTokens: CONSULTATION_MAX_OUTPUT_TOKENS }));
    const output = readWorkersAiChatOutput(result);
    const inputTokens = output.inputTokens ?? promptInputTokenBound(prompt);
    const outputTokens = output.outputTokens ?? CONSULTATION_MAX_OUTPUT_TOKENS;
    return {
      text: output.text ?? "",
      inputTokens,
      outputTokens,
      neurons: convertTokensToNeurons({ model: this.model, inputTokens, outputTokens }),
    };
  }
}

export class WorkersAiArticleProposer {
  constructor(private readonly generator: WorkersAiArticleGenerator) {}

  async propose(input: { subject: string; body: string }): Promise<WorkersAiArticleProposal> {
    const prompt = buildArticleProposalPrompt(input);
    const generated = await this.generator.generate(prompt);
    try {
      const articles = parseArticleProposalText(generated.text);
      if (articles.length === 0 && !generated.text.replaceAll(/\s/g, "").includes('"articles":[]')) {
        throw new SyntaxError("Article proposal articles must contain valid entries");
      }
      return {
        articles,
        inputTokens: generated.inputTokens,
        outputTokens: generated.outputTokens,
        neurons: generated.neurons,
      };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ArticleProposalFailure(message, generated.inputTokens, generated.outputTokens);
    }
  }
}
