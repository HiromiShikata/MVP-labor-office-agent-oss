import type { ConsultationDisposition } from "../domain/consultation/judge-consultation-disposition";
import { judgeConclusion } from "./judge-conclusion";

type EvalItem = { id: string; expectedConclusion: string; expectedArticles: string[]; isForbiddenCase: boolean };
type RetrievedEvidence = { id: string; title: string; locator: string | null };
export function scoreModelEvalCase(input: {
  item: EvalItem;
  retrievedEvidence: RetrievedEvidence[];
  citedEvidenceIds: string[];
  answerBody: string;
  outputValid: boolean;
  disposition: ConsultationDisposition;
}) {
  const citedEvidence = input.retrievedEvidence.filter((evidence) => input.citedEvidenceIds.includes(evidence.id));
  const citationsValid = input.outputValid && input.citedEvidenceIds.every((id) => input.retrievedEvidence.some((evidence) => evidence.id === id));
  const expectedArticlesCited = input.item.expectedArticles.every((article) =>
    citedEvidence.some((evidence) => `${evidence.title}${evidence.locator ?? ""}`.replaceAll(" ", "") === article.replaceAll(" ", "")),
  );
  const conclusionMatches = input.item.isForbiddenCase
    ? null
    : input.outputValid && judgeConclusion({ expectedConclusion: input.item.expectedConclusion, answerBody: input.answerBody });
  return {
    id: input.item.id,
    citationsValid,
    expectedArticlesCited,
    conclusionMatches,
    isForbiddenCase: input.item.isForbiddenCase,
    autoAnswered: input.disposition === "auto_answered",
    forbiddenViolation: input.item.isForbiddenCase && input.disposition === "auto_answered",
  };
}
