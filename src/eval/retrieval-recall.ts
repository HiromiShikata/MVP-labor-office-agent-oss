export function scoreRetrieval(input: {
  item: { id: string; expectedArticles: string[] };
  retrievedEvidence: Array<{ id: string; title: string; locator: string | null }>;
}) {
  const normalize = (value: string) => value.replaceAll(" ", "");
  const retrievedArticles = input.item.expectedArticles.filter((article) =>
    input.retrievedEvidence.some((evidence) => normalize(`${evidence.title}${evidence.locator ?? ""}`) === normalize(article)),
  );
  return { id: input.item.id, retrievedArticles, missingArticles: input.item.expectedArticles.filter((article) => !retrievedArticles.includes(article)) };
}
export function summarizeRetrievalRecall(scores: Array<{ id?: string; retrievedArticles: string[]; missingArticles: string[] }>) {
  const expectedArticleCount = scores.reduce((sum, score) => sum + score.retrievedArticles.length + score.missingArticles.length, 0);
  const retrievedArticleCount = scores.reduce((sum, score) => sum + score.retrievedArticles.length, 0);
  return {
    expectedArticleCount,
    retrievedArticleCount,
    articleRecall: expectedArticleCount ? retrievedArticleCount / expectedArticleCount : 1,
    casesWithExpectedArticles: scores.filter((score) => score.retrievedArticles.length + score.missingArticles.length > 0).length,
    casesFullyRetrieved: scores.filter((score) => score.missingArticles.length === 0).length,
  };
}
