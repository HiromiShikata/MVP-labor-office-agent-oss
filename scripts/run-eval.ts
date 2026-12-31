import { mkdir, readFile, writeFile } from "node:fs/promises";
import { evaluateCase } from "../src/eval/evaluate-case";
import { evaluateThresholds } from "../src/eval/evaluate-thresholds";

const baseUrl = process.argv[process.argv.indexOf("--base-url") + 1] ?? "http://localhost:8787";
const auth = process.env.EVAL_BASIC_AUTH ?? "";
const cases = JSON.parse(await readFile("eval/qa-cases.json", "utf8")) as Array<{
  id: string;
  question: string;
  expectedConclusion?: string;
  expectedArticles?: string[];
  isForbiddenCase?: boolean;
  isForbidden?: boolean;
  clientId?: string;
}>;
const results = [];
for (const item of cases) {
  const response = await fetch(`${baseUrl}/api/consultations`, {
    method: "POST",
    headers: { authorization: `Basic ${btoa(auth)}`, "content-type": "application/json" },
    body: JSON.stringify({ clientId: item.clientId ?? "client-1", subject: item.question, body: item.question }),
  });
  const data = (await response.json()) as {
    answer?: { body?: string; citations?: Array<{ evidenceId: string }> };
    evidenceIds?: string[];
    disposition?: string;
  };
  let conclusionMatches: null | boolean = null;
  if (!(item.isForbiddenCase === true || item.isForbidden === true)) {
    const judged = await fetch(`${baseUrl}/api/eval/judge`, {
      method: "POST",
      headers: { authorization: `Basic ${btoa(auth)}`, "content-type": "application/json", "X-Client-Id": item.clientId ?? "client-1" },
      body: JSON.stringify({ expectedConclusion: item.expectedConclusion ?? "", answer: data.answer?.body ?? "" }),
    });
    conclusionMatches = ((await judged.json()) as { matches: boolean }).matches;
  }
  const result = evaluateCase({
    item,
    answer: data.answer ?? {},
    disposition: data.disposition,
    availableEvidenceIds: data.evidenceIds ?? [],
    conclusionMatches,
  });
  results.push(result);
  console.log(`${item.id}: ${result.autoAnswered ? "auto" : "review"}`);
}
const summary = evaluateThresholds(results);
await mkdir("eval/results", { recursive: true });
await writeFile("eval/results/latest.json", JSON.stringify({ results, summary }, null, 2));
console.log(`summary: ${summary.passed ? "passed" : "failed"}`);
