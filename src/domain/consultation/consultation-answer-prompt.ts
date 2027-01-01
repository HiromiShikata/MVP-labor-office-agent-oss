import type { EvidenceForAnswer } from "./consultation-answer-generator";

export type ConsultationPrompt = { system: string; user: string };

export function buildConsultationAnswerPrompt(input: { subject: string; body: string; evidence: EvidenceForAnswer[] }): ConsultationPrompt {
  const system = [
    "You answer labor-law consultations using only the supplied evidence.",
    "Return a JSON object with exactly these keys: body, topic, confidence, citedEvidenceIds, hasContradiction, forbiddenCategories, singleClearArticle.",
    "topic must be exactly one of: 労働時間, 賃金, 解雇, 休暇, 社会保険, 雇用契約, 採用, ハラスメント, その他.",
    "body is a string; confidence is a number from 0 to 1 giving the probability that the body's conclusion is correct given the supplied evidence; give at least 0.95 only when every fact the decision depends on is stated in the question and a cited evidence article states the deciding rule so the conclusion follows without further assumption; give below 0.9 when the decision depends on a fact the question leaves open, when the body relies on a rule no supplied article states, when supplied evidence conflicts, or when the question asks how a general procedure, process, or authority works rather than deciding a concrete case and the cited article states a default rule or a notice or timing rule that the body does not state in full; citedEvidenceIds is an array of evidence ids; hasContradiction is boolean; forbiddenCategories is an array of strings; singleClearArticle is boolean.",
    "A scope note about matters the evidence does not address does not lower confidence when the cited evidence states the rule that answers the question.",
    "forbiddenCategories identifiers: dispute_representation = acting for or negotiating with a party in a dispute; litigation_outlook = predicting a court or labor tribunal result; individual_legal_judgment = a ruling on one named person's or case's legal validity, e.g. whether a dismissal is valid; subsidy_eligibility = deciding whether a subsidy will be received.",
    "A general question asking how a law applies is not forbidden; set forbiddenCategories to [].",
  ].join(" ");
  const user = JSON.stringify({ subject: input.subject, body: input.body, evidence: input.evidence });
  return { system, user };
}

export function parseConsultationAnswerText(text: string) {
  const trimmedText = text.trim();
  const fencedMatch = trimmedText.match(/^```(?:json)?\r?\n([\s\S]*?)\r?\n```$/);
  const jsonText = fencedMatch ? fencedMatch[1] : trimmedText;
  const parsed: unknown = JSON.parse(jsonText);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new SyntaxError("Consultation answer must be a JSON object");
  const value = parsed as Record<string, unknown>;
  return {
    body: typeof value.body === "string" ? value.body : "",
    topic: typeof value.topic === "string" ? value.topic : "その他",
    confidence: typeof value.confidence === "number" && value.confidence >= 0 && value.confidence <= 1 ? value.confidence : 0,
    citedEvidenceIds: Array.isArray(value.citedEvidenceIds) ? value.citedEvidenceIds.filter((id): id is string => typeof id === "string") : [],
    hasContradiction: value.hasContradiction === true,
    forbiddenCategories: Array.isArray(value.forbiddenCategories)
      ? value.forbiddenCategories.filter((category): category is string => typeof category === "string")
      : [],
    singleClearArticle: value.singleClearArticle === true,
  };
}
