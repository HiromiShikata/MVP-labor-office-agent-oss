import { mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildEvidenceArticleLookup } from "../src/adapter/d1/evidence-article-query";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL } from "../src/adapter/d1/evidence-fts-query";
import { retrieveConsultationEvidence } from "../src/domain/consultation/retrieve-consultation-evidence";
import { buildEvidenceDatabase } from "../src/eval/build-evidence-database";
import { assertDisjointEvalCaseSets, EVAL_CASE_SET_PATHS } from "../src/eval/eval-case-sets";
import { ARTICLE_PROPOSAL_MODEL, proposeArticles } from "../src/eval/propose-articles";
import { createClaudeCliProvider } from "../src/eval/providers/claude-cli-provider";
import { scoreRetrieval, summarizeRetrievalRecall } from "../src/eval/retrieval-recall";

type EvalCase = { id: string; question: string; expectedArticles: string[]; isForbiddenCase: boolean };
const [tuning, heldout] = await Promise.all(
  (["tuning", "heldout"] as const).map(async (set) => JSON.parse(await readFile(EVAL_CASE_SET_PATHS[set], "utf8")) as EvalCase[]),
);
assertDisjointEvalCaseSets({ tuning, heldout });
const database = await buildEvidenceDatabase(fileURLToPath(new URL("../migrations", import.meta.url)));
const workingDirectory = process.cwd();
const articleProposalProvider = createClaudeCliProvider({ model: ARTICLE_PROPOSAL_MODEL, workingDirectory });
const scores = [];
for (const item of [...tuning, ...heldout]) {
  const searchFullText = async (query: string) => {
    const matchQuery = buildEvidenceMatchQuery(query);
    if (matchQuery === null) return [];
    return (
      database.prepare(EVIDENCE_FTS_SQL).all(matchQuery) as Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>
    ).map((row) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url, body: row.body }));
  };
  const findEvidenceByArticles = async (articles: Parameters<typeof buildEvidenceArticleLookup>[0]) => {
    const lookup = buildEvidenceArticleLookup(articles);
    if (lookup === null) return [];
    return (
      database.prepare(lookup.sql).all(...lookup.params) as Array<{ id: string; title: string; locator: string | null; source_url: string; body: string }>
    ).map((row) => ({ id: row.id, title: row.title, locator: row.locator, sourceUrl: row.source_url, body: row.body }));
  };
  const retrieval = await retrieveConsultationEvidence(
    { subject: item.question, body: item.question },
    {
      searchFullText,
      findEvidenceByArticles,
      proposeArticles: (input) => proposeArticles(articleProposalProvider, input),
    },
  );
  if (retrieval.proposalFailureMessage) console.error(`Article proposal failure: ${retrieval.proposalFailureMessage}`);
  scores.push({
    set: tuning.includes(item) ? ("tuning" as const) : ("heldout" as const),
    ...scoreRetrieval({ item, retrievedEvidence: retrieval.evidence }),
  });
}
database.close();
const tuningScores = scores.filter((score) => score.set === "tuning");
const heldoutScores = scores.filter((score) => score.set === "heldout");
const formatJson = (value: unknown) =>
  `${JSON.stringify(value, null, 2).replace(
    /\[\n(\s*(?:"(?:\\.|[^"\\])*"(?:,\n)?\s*)+)\]/g,
    (_, content: string) => `[${content.trim().replace(/\s+/g, " ").replace(/,$/, "")}]`,
  )}\n`;
console.table(
  scores.map((score) => ({ id: score.id, retrieved: score.retrievedArticles.join(", ") || "-", missing: score.missingArticles.join(", ") || "-" })),
);
console.table([summarizeRetrievalRecall(tuningScores), summarizeRetrievalRecall(heldoutScores)]);
await mkdir("eval/results", { recursive: true });
await writeFile(
  "eval/results/retrieval.json",
  formatJson({
    generatedAt: new Date().toISOString(),
    tuning: summarizeRetrievalRecall(tuningScores),
    heldout: summarizeRetrievalRecall(heldoutScores),
    cases: scores.map((score) => ({ set: score.set, id: score.id, retrievedArticles: score.retrievedArticles, missingArticles: score.missingArticles })),
  }),
);
