import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { formatLawLocator } from "../src/domain/law/format-law-locator";
import { splitLawArticles } from "../src/domain/law/split-law-articles";

const lawIds = [
  "322AC0000000049",
  "322M40000100023",
  "403AC0000000076",
  "419AC0000000128",
  "215M10000008036",
  "329M50000100037",
  "350M50002000003",
  "325AC0000000205",
];
const argumentIndex = process.argv.indexOf("--from-files");
const directory = argumentIndex >= 0 ? process.argv[argumentIndex + 1] : undefined;
if (argumentIndex >= 0 && !directory) throw new Error("--from-files directory is required");
const sql: string[] = [];
const fetchedAt = new Date().toISOString();
const failedLawIds: string[] = [];
for (const lawId of lawIds) {
  let raw: string;
  try {
    raw = directory
      ? await readFile(join(directory, `${lawId}.json`), "utf8")
      : await (async () => {
          const response = await fetch(`https://laws.e-gov.go.jp/api/2/law_data/${lawId}`);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.text();
        })();
  } catch (error) {
    failedLawIds.push(`${lawId}: ${error instanceof Error ? error.message : String(error)}`);
    continue;
  }
  const data = JSON.parse(raw);
  const revision = data.revision_info ?? {};
  const title = revision.law_title ?? data.law_info?.law_num ?? lawId;
  const entries = splitLawArticles(data.law_full_text, { lawId, lawTitle: title, fetchedAt, sourceUrl: `https://laws.e-gov.go.jp/api/2/law_data/${lawId}` });
  for (const entry of entries) {
    const body = entry.body.replaceAll("'", "''");
    const locator = formatLawLocator({ articleNumber: entry.articleNumber, paragraphNumber: entry.paragraphNumber });
    const version = String(revision.law_revision_id ?? revision.updated ?? "").replaceAll("'", "''");
    const effective = revision.amendment_enforcement_date;
    const effectiveSql = effective ? `'${effective}'` : "NULL";
    sql.push(
      `INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES ('${lawId}-${entry.articleNumber}-${entry.paragraphNumber}','law','${title.replaceAll("'", "''")}','${locator}','${entry.sourceUrl}','${version}',${effectiveSql},NULL,'${fetchedAt}','${body}');`,
    );
  }
}
await writeFile("migrations/0003_laws.sql", `${sql.join("\n")}\n`);
if (failedLawIds.length) {
  console.error(`Failed to ingest laws: ${failedLawIds.join(", ")}`);
  process.exitCode = 1;
}
