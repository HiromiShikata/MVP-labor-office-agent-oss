import type { ArticleProposal, ProposedArticle } from "./article-proposal";
import { consultationEvidenceQuery } from "./consultation-evidence-query";

export type ConsultationEvidenceRetrievalPorts<Row extends { id: string }> = {
  searchFullText(query: string): Promise<Row[]>;
  findEvidenceByArticles(articles: ProposedArticle[]): Promise<Row[]>;
  proposeArticles(input: { subject: string; body: string }): Promise<ArticleProposal>;
};

export function mergeArticleAndFullTextEvidence<Row extends { id: string }>(articleRows: Row[], fullTextRows: Row[]): Row[] {
  const seenIds = new Set<string>();
  return [...articleRows, ...fullTextRows].filter((row) => {
    if (seenIds.has(row.id)) return false;
    seenIds.add(row.id);
    return true;
  });
}

export async function retrieveConsultationEvidence<Row extends { id: string }>(
  input: { subject: string; body: string },
  ports: ConsultationEvidenceRetrievalPorts<Row>,
): Promise<{ evidence: Row[]; proposal: ArticleProposal | null; proposalFailureMessage: string }> {
  let proposal: ArticleProposal;
  try {
    proposal = await ports.proposeArticles(input);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const inputTokens =
      typeof error === "object" && error !== null && "inputTokens" in error && typeof error.inputTokens === "number" ? error.inputTokens : undefined;
    const outputTokens =
      typeof error === "object" && error !== null && "outputTokens" in error && typeof error.outputTokens === "number" ? error.outputTokens : undefined;
    const failedProposal = inputTokens !== undefined && outputTokens !== undefined ? { articles: [], inputTokens, outputTokens } : null;
    return { evidence: await ports.searchFullText(consultationEvidenceQuery(input)), proposal: failedProposal, proposalFailureMessage: message };
  }
  if (!proposal.articles.length) return { evidence: await ports.searchFullText(consultationEvidenceQuery(input)), proposal, proposalFailureMessage: "" };
  try {
    const articleRows = await ports.findEvidenceByArticles(proposal.articles);
    return {
      evidence: mergeArticleAndFullTextEvidence(articleRows, await ports.searchFullText(consultationEvidenceQuery(input))),
      proposal,
      proposalFailureMessage: "",
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const inputTokens = typeof proposal.inputTokens === "number" ? proposal.inputTokens : undefined;
    const outputTokens = typeof proposal.outputTokens === "number" ? proposal.outputTokens : undefined;
    return {
      evidence: await ports.searchFullText(consultationEvidenceQuery(input)),
      proposal: inputTokens !== undefined && outputTokens !== undefined ? proposal : null,
      proposalFailureMessage: message,
    };
  }
}
