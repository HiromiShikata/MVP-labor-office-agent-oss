import { classifyForbiddenCategories } from "./classify-forbidden-category";
import type { ConsultationAnswer, EvidenceForAnswer } from "./consultation-answer-generator";
import { normalizeConsultationTopic } from "./consultation-topic";
import { judgeConsultationDisposition } from "./judge-consultation-disposition";

export function judgeGeneratedConsultationAnswer(input: { answer: ConsultationAnswer; subject: string; body: string; evidence: EvidenceForAnswer[] }) {
  const answer = {
    ...input.answer,
    topic: normalizeConsultationTopic(input.answer.topic),
    citedEvidenceIds: input.answer.citedEvidenceIds.filter((id) => input.evidence.some((item) => item.id === id)),
  };
  const forbiddenCategories = answer.forbiddenCategories?.length ? answer.forbiddenCategories : classifyForbiddenCategories(`${input.subject} ${input.body}`);
  const judgment = judgeConsultationDisposition({
    confidence: answer.confidence,
    evidenceCount: answer.citedEvidenceIds.length,
    singleClearArticle: answer.singleClearArticle === true,
    hasContradiction: answer.hasContradiction,
    forbiddenCategories,
  });
  return { answer, ...judgment };
}
