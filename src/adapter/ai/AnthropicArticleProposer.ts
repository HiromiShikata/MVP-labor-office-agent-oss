import Anthropic from "@anthropic-ai/sdk";
import type { ArticleProposal } from "../../domain/consultation/article-proposal";
import { buildArticleProposalPrompt, parseArticleProposalText } from "../../domain/consultation/article-proposal";

type AnthropicMessagesClient = { messages: { create(params: unknown): Promise<unknown> } };

export class ArticleProposalFailure extends Error {
  constructor(
    message: string,
    readonly inputTokens: number | undefined,
    readonly outputTokens: number | undefined,
  ) {
    super(message);
  }
}

export class AnthropicArticleProposer {
  private readonly client: AnthropicMessagesClient;
  constructor(
    apiKey: string,
    readonly model: string,
    client?: AnthropicMessagesClient,
  ) {
    this.client = client ?? (new Anthropic({ apiKey }) as unknown as AnthropicMessagesClient);
  }
  async propose(input: { subject: string; body: string }): Promise<ArticleProposal> {
    const prompt = buildArticleProposalPrompt(input);
    const result = (await this.client.messages.create({
      model: this.model,
      max_tokens: 1024,
      system: prompt.system,
      messages: [{ role: "user", content: prompt.user }],
    })) as { content?: Array<{ type?: string; text?: string }>; usage?: { input_tokens?: number; output_tokens?: number } };
    const text = result.content?.find((block) => block.type === "text")?.text;
    const inputTokens = result.usage?.input_tokens;
    const outputTokens = result.usage?.output_tokens;
    if (!text) throw new ArticleProposalFailure("Anthropic article proposal response has no text block", inputTokens, outputTokens);
    try {
      return { articles: parseArticleProposalText(text), inputTokens, outputTokens };
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new ArticleProposalFailure(message, inputTokens, outputTokens);
    }
  }
}
