import type { ProposedArticle } from "../../../consultation/article-proposal";
import type { ConsultationEvidenceRecord, EvidenceRecord } from "./consultation-repository";

export type EvidenceCatalogRecord = Omit<EvidenceRecord, "body"> & {
  kind: "law" | "guidance";
  sourceVersion: string;
  effectiveOn: string | null;
  body?: string;
};

export type { EvidenceRecord } from "./consultation-repository";
export type EvidenceListCriteria = { query: string; kind: EvidenceCatalogRecord["kind"] | null; limit: number; offset: number };
export interface EvidenceRepository {
  search(query: string): Promise<ConsultationEvidenceRecord[]>;
  findEvidenceByArticles?(articles: ProposedArticle[]): Promise<ConsultationEvidenceRecord[]>;
  findByIds(ids: string[]): Promise<Array<Pick<EvidenceRecord, "id" | "title" | "locator" | "sourceUrl">>>;
  list?(criteria: EvidenceListCriteria): Promise<{ records: EvidenceCatalogRecord[]; total: number }>;
  find?(id: string): Promise<EvidenceCatalogRecord | null>;
}
export type EvidenceCatalogRepository = EvidenceRepository;
export type ConsultationEvidenceRepository = {
  search(query: string): Promise<ConsultationEvidenceRecord[]>;
  findEvidenceByArticles?: (articles: ProposedArticle[]) => Promise<ConsultationEvidenceRecord[]>;
  findByIds?: (ids: string[]) => Promise<Array<Pick<EvidenceRecord, "id" | "title" | "locator" | "sourceUrl">>>;
};
