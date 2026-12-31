import type { ProposedArticle } from "../../domain/consultation/article-proposal";

const MAX_ARTICLE_PROPOSALS = 20;

function escapeLikePattern(value: string): string {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_");
}

export function buildEvidenceArticleLookup(articles: ProposedArticle[]): { sql: string; params: string[] } | null {
  const proposals = articles.slice(0, MAX_ARTICLE_PROPOSALS);
  if (proposals.length === 0) return null;
  const conditions: string[] = [];
  const params: string[] = [];
  for (const article of proposals) {
    conditions.push("(evidence.title = ? AND (evidence.locator = ? OR evidence.locator LIKE ? ESCAPE '\\'))");
    params.push(article.lawTitle, article.locator, `${escapeLikePattern(article.locator)}第%`);
  }
  return {
    sql: `SELECT evidence.id,evidence.title,evidence.locator,evidence.source_url,evidence.body FROM evidence WHERE ${conditions.join(" OR ")}`,
    params,
  };
}
