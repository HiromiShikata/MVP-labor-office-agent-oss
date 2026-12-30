import { readdir, readFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { buildEvidenceArticleLookup } from "../adapter/d1/evidence-article-query";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL } from "../adapter/d1/evidence-fts-query";
import { mergeArticleAndFullTextEvidence } from "../domain/consultation/retrieve-consultation-evidence";

type DatabaseForEvaluation = {
  exec(sql: string): void;
  close(): void;
  prepare(statement: string): { get(...values: unknown[]): { count: number; [key: string]: unknown }; all(...values: unknown[]): unknown[] };
};
const requireFromEvaluation = createRequire(import.meta.url);
const { DatabaseSync } = requireFromEvaluation("node:sqlite") as { DatabaseSync: new (path: string) => DatabaseForEvaluation };
export async function buildEvidenceDatabase(migrationsDirectory: string): Promise<DatabaseForEvaluation> {
  const database = new DatabaseSync(":memory:");
  for (const migration of (await readdir(migrationsDirectory)).filter((name) => name.endsWith(".sql")).sort())
    database.exec(await readFile(`${migrationsDirectory}/${migration}`, "utf8"));
  return database as unknown as DatabaseForEvaluation;
}
type EvidenceSearchResult = { id: string; title: string; locator: string | null; source_url: string; body: string };

export function searchEvidence(
  database: DatabaseForEvaluation,
  text: string,
  proposals: import("../domain/consultation/article-proposal").ProposedArticle[] = [],
) {
  const articleLookup = buildEvidenceArticleLookup(proposals);
  const articleRows = articleLookup === null ? [] : (database.prepare(articleLookup.sql).all(...articleLookup.params) as EvidenceSearchResult[]);
  const query = buildEvidenceMatchQuery(text);
  const textRows = query === null ? [] : (database.prepare(EVIDENCE_FTS_SQL).all(query) as EvidenceSearchResult[]);
  return mergeArticleAndFullTextEvidence(articleRows, textRows).map((row) => ({
    id: row.id,
    title: row.title,
    locator: row.locator,
    sourceUrl: row.source_url,
    body: row.body,
  }));
}
