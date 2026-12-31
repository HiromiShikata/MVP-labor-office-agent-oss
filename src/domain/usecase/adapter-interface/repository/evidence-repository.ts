import type { ProposedArticle } from "../../../consultation/article-proposal";
import type { EvidenceRecord } from "./consultation-repository";
export interface EvidenceRepository {
  search(query: string): Promise<EvidenceRecord[]>;
  findEvidenceByArticles?(articles: ProposedArticle[]): Promise<EvidenceRecord[]>;
  findByIds(ids: string[]): Promise<Array<Pick<EvidenceRecord, "id" | "title" | "locator" | "sourceUrl">>>;
}
