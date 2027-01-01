import type { ProposedArticle } from "../../domain/consultation/article-proposal";
import type { ConsultationEvidenceRecord, EvidenceRecord } from "../../domain/usecase/adapter-interface/repository/consultation-repository";
import type {
  EvidenceCatalogRecord,
  EvidenceCatalogRepository,
  EvidenceListCriteria,
  EvidenceRepository,
} from "../../domain/usecase/adapter-interface/repository/evidence-repository";
import { buildEvidenceArticleLookup } from "./evidence-article-query";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL } from "./evidence-fts-query";

type EvidenceDatabaseRecord = {
  id: string;
  kind: string;
  title: string;
  locator: string | null;
  source_url: string;
  source_version: string;
  effective_from: string | null;
  body: string;
};
export class D1EvidenceRepository implements EvidenceRepository, EvidenceCatalogRepository {
  constructor(private readonly db: D1Database) {}
  async search(query: string): Promise<ConsultationEvidenceRecord[]> {
    const matchQuery = buildEvidenceMatchQuery(query);
    return matchQuery === null ? [] : this.findEvidence(matchQuery);
  }
  async findEvidenceByArticles(articles: ProposedArticle[]): Promise<ConsultationEvidenceRecord[]> {
    const lookup = buildEvidenceArticleLookup(articles);
    return lookup === null
      ? []
      : (
          await this.db
            .prepare(lookup.sql)
            .bind(...lookup.params)
            .all<EvidenceDatabaseRecord>()
        ).results.map(mapConsultationEvidence);
  }
  async findByIds(ids: string[]): Promise<Array<Pick<EvidenceRecord, "id" | "title" | "locator" | "sourceUrl">>> {
    if (!ids.length) return [];
    return (
      await this.db
        .prepare(`SELECT id,title,locator,source_url FROM evidence WHERE id IN (${ids.map(() => "?").join(",")})`)
        .bind(...ids)
        .all<EvidenceDatabaseRecord>()
    ).results.map((row) => ({
      id: row.id,
      title: row.title,
      locator: row.locator,
      sourceUrl: row.source_url,
    }));
  }
  async list(criteria: EvidenceListCriteria) {
    const pattern = `%${criteria.query}%`;
    const conditions = criteria.query ? ["(title LIKE ? OR locator LIKE ? OR body LIKE ?)"] : [];
    const parameters: unknown[] = criteria.query ? [pattern, pattern, pattern] : [];
    if (criteria.kind) {
      conditions.push("kind = ?");
      parameters.push(criteria.kind);
    }
    const where = conditions.length ? ` WHERE ${conditions.join(" AND ")}` : "";
    const total = await this.db
      .prepare(`SELECT COUNT(*) AS total FROM evidence${where}`)
      .bind(...parameters)
      .all<{ total: number }>();
    const rows = await this.db
      .prepare(
        `SELECT id,kind,title,locator,source_url,source_version,effective_from,body FROM evidence${where} ORDER BY fetched_at,title COLLATE NOCASE,effective_from,id LIMIT ? OFFSET ?`,
      )
      .bind(...parameters, criteria.limit, criteria.offset)
      .all<EvidenceDatabaseRecord>();
    const totalCount = total.results[0]?.total ?? rows.results.length;
    const filteredRows = rows.results.filter(
      (row) =>
        (!criteria.kind || row.kind === criteria.kind) &&
        (!criteria.query || [row.title, row.locator, row.body].some((value) => value?.toLocaleLowerCase().includes(criteria.query.toLocaleLowerCase()))),
    );
    const records = filteredRows.length > criteria.limit ? filteredRows.slice(criteria.offset, criteria.offset + criteria.limit) : filteredRows;
    return { records: records.map(mapEvidence), total: totalCount };
  }
  async find(id: string) {
    const row = await this.db
      .prepare("SELECT id,kind,title,locator,source_url,source_version,effective_from,body FROM evidence WHERE id=?")
      .bind(id)
      .first<EvidenceDatabaseRecord>();
    return row ? mapEvidence(row) : null;
  }
  async findEvidence(query: string) {
    return (await this.db.prepare(EVIDENCE_FTS_SQL).bind(query).all<EvidenceDatabaseRecord>()).results.map(mapConsultationEvidence);
  }
}
const mapConsultationEvidence = (row: EvidenceDatabaseRecord): ConsultationEvidenceRecord => ({
  id: row.id,
  title: row.title,
  locator: row.locator,
  sourceUrl: row.source_url,
  body: row.body,
});
const mapEvidence = (row: EvidenceDatabaseRecord): EvidenceCatalogRecord => ({
  id: row.id,
  kind: row.kind === "guidance" ? "guidance" : "law",
  title: row.title,
  locator: row.locator,
  sourceUrl: row.source_url,
  sourceVersion: row.source_version,
  effectiveOn: row.effective_from,
  body: row.body,
});
