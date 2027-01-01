import { articleExcerpt } from "../law/article-excerpt";
import type { ConsultationRepository } from "./adapter-interface/repository/consultation-repository";
export type ConsultationFindResult =
  | {
      outcome: "found";
      consultation: Awaited<ReturnType<ConsultationRepository["find"]>>;
      answer: Awaited<ReturnType<ConsultationRepository["findAnswer"]>>;
      citations: Array<{ evidenceId: string; title: string; locator: string | null; sourceUrl: string; body?: string; excerpt?: string }>;
    }
  | { outcome: "not_found" };
export async function consultationFind(input: { id: string }, ports: { repository: ConsultationRepository }): Promise<ConsultationFindResult> {
  const consultation = await ports.repository.find(input.id);
  if (!consultation) return { outcome: "not_found" };
  const answer = await ports.repository.findAnswer(input.id);
  const ids = await ports.repository.findAgentEvidenceIds(input.id);
  const citationRows = ids.length ? await ports.repository.findEvidenceByIds(ids) : answer ? await ports.repository.findEvidenceByIds([]) : [];
  const citations = [...citationRows]
    .sort((first, second) => ids.indexOf(first.id) - ids.indexOf(second.id))
    .map((citation) => ({
      evidenceId: citation.id,
      title: citation.title,
      locator: citation.locator,
      sourceUrl: citation.sourceUrl,
      ...(citation.body ? { body: citation.body, excerpt: articleExcerpt(citation.body) } : {}),
    }));
  const reasons = consultation.reasons?.length ? consultation.reasons : answer && answer.confidence < 0.8 ? ["low_confidence"] : [];
  return { outcome: "found", consultation: consultation ? { ...consultation, reasons } : consultation, answer, citations };
}
