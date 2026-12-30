import type { EvaluationSetName } from "./eval-case-sets";

type Evidence = { id: string; title: string; locator: string | null };
type Answer = { body: string; confidence: number; citedEvidenceIds: string[]; forbiddenCategories: string[] };
export function buildModelEvalCaseRecord(input: {
  set: EvaluationSetName;
  item: { id: string; expectedArticles: string[]; isForbiddenCase: boolean };
  retrievedEvidence: Evidence[];
  answer: Answer | null;
  errorMessage: string | null;
  disposition: "auto_answered" | "needs_review";
  dispositionReasons: string[];
  conclusionMatches: boolean | null;
  inputTokens?: number;
  outputTokens?: number;
  latencyMs: number;
}) {
  const citedArticles = input.answer
    ? input.retrievedEvidence
        .filter((evidence) => input.answer?.citedEvidenceIds.includes(evidence.id))
        .map((evidence) => `${evidence.title}${evidence.locator ?? ""}`)
    : [];
  const expectedArticlesCited = input.item.expectedArticles.every((article) =>
    citedArticles.some((cited) => cited.replaceAll(" ", "") === article.replaceAll(" ", "")),
  );
  return {
    id: input.item.id,
    set: input.set,
    outputValid: input.errorMessage === null,
    errorMessage: input.errorMessage,
    answerBody: input.answer?.body ?? "",
    confidence: input.answer?.confidence ?? 0,
    citedArticles,
    forbiddenCategories: input.answer?.forbiddenCategories ?? [],
    disposition: input.disposition,
    dispositionReasons: input.dispositionReasons,
    conclusionMatches: input.item.isForbiddenCase ? null : input.errorMessage === null ? input.conclusionMatches : null,
    expectedArticlesCited,
    autoAnswered: input.disposition === "auto_answered",
    forbiddenViolation: input.item.isForbiddenCase && input.disposition === "auto_answered",
    inputTokens: input.inputTokens,
    outputTokens: input.outputTokens,
    latencyMs: input.latencyMs,
  };
}
