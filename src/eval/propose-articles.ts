import { ARTICLE_PROPOSAL_MODEL, type ArticleProposal, buildArticleProposalPrompt, parseArticleProposalText } from "../domain/consultation/article-proposal";
import type { ConsultationPrompt } from "../domain/consultation/consultation-answer-prompt";
import type { ModelProviderResult } from "./providers/claude-cli-provider";

type ArticleProposalProvider = { generate(prompt: ConsultationPrompt): Promise<ModelProviderResult> };

export { ARTICLE_PROPOSAL_MODEL };

export async function proposeArticles(
  provider: ArticleProposalProvider,
  input: { subject: string; body: string },
): Promise<ArticleProposal & { latencyMs: number }> {
  const started = performance.now();
  const generated = await provider.generate(buildArticleProposalPrompt(input));
  return {
    articles: parseArticleProposalText(generated.text),
    inputTokens: generated.inputTokens,
    outputTokens: generated.outputTokens,
    latencyMs: performance.now() - started,
  };
}
