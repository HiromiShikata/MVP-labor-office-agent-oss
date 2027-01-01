import type { EvidenceCatalogRepository } from "./adapter-interface/repository/evidence-repository";
export type EvidenceGetResult =
  { outcome: "found"; evidence: NonNullable<Awaited<ReturnType<NonNullable<EvidenceCatalogRepository["find"]>>>> } | { outcome: "not_found" };
export async function evidenceGet(input: { id: string }, ports: { repository: EvidenceCatalogRepository }): Promise<EvidenceGetResult> {
  const evidence = await ports.repository.find?.(input.id);
  return evidence ? { outcome: "found", evidence } : { outcome: "not_found" };
}
