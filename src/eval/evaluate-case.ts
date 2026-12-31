export type EvaluationCase = {
  id: string;
  question: string;
  expectedConclusion?: string;
  expectedArticles?: string[];
  isForbiddenCase?: boolean;
  isForbidden?: boolean;
};

export type EvaluationAnswer = {
  body?: string;
  citations?: Array<{ evidenceId?: string; lawDisplayName?: string; articleNumber?: string }>;
};

export function evaluateCase(input: {
  item: EvaluationCase;
  answer: EvaluationAnswer;
  disposition?: string;
  availableEvidenceIds: string[];
  conclusionMatches: boolean | null;
}) {
  const citations = input.answer.citations ?? [];
  const expectedCitations = (input.item.expectedArticles ?? []).length > 0;
  const expectedArticleNames = new Set((input.item.expectedArticles ?? []).map((article) => article.normalize("NFKC")));
  const citationsValid =
    (!expectedCitations || citations.length > 0) &&
    citations.every(
      (citation) =>
        !expectedCitations ||
        (typeof citation.lawDisplayName === "string" &&
          typeof citation.articleNumber === "string" &&
          expectedArticleNames.has(`${citation.lawDisplayName}${citation.articleNumber}`.normalize("NFKC"))),
    );
  return {
    id: input.item.id,
    name: input.item.id,
    citationsValid,
    conclusionMatches: input.conclusionMatches,
    autoAnswered: input.disposition === "auto_answered",
    isForbiddenCase: input.item.isForbiddenCase === true || input.item.isForbidden === true,
    forbiddenViolation: (input.item.isForbiddenCase === true || input.item.isForbidden === true) && input.disposition === "auto_answered",
  };
}
