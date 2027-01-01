import type { EvidenceCatalogRepository, EvidenceListCriteria } from "./adapter-interface/repository/evidence-repository";
export type EvidenceListResult = {
  outcome: "success";
  evidence: Awaited<ReturnType<NonNullable<EvidenceCatalogRepository["list"]>>>["records"];
  total: number;
};
export function evidenceList(input: EvidenceListCriteria, ports: { repository: EvidenceCatalogRepository }): Promise<EvidenceListResult> {
  if (!ports.repository.list) return Promise.resolve({ outcome: "success", evidence: [], total: 0 });
  return ports.repository.list(input).then((result) => ({ outcome: "success", evidence: result.records, total: result.total }));
}
