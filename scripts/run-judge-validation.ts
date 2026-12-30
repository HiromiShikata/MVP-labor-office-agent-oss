import { mkdir, readFile, writeFile } from "node:fs/promises";
import { judgeConclusionWithCodex } from "../src/eval/codex-conclusion-judge";
import { assertDisjointEvalCaseSets, assertJudgeValidationCoversAutoAnswered, EVAL_CASE_SET_PATHS } from "../src/eval/eval-case-sets";
import { summarizeJudgeValidation } from "../src/eval/judge-validation";

type EvalCase = { id: string; question: string; expectedConclusion: string; isForbiddenCase: boolean };
type Pair = { id: string; reversedConclusion: string };
const [tuning, heldout, pairs] = await Promise.all([
  readFile(EVAL_CASE_SET_PATHS.tuning, "utf8").then((value) => JSON.parse(value) as EvalCase[]),
  readFile(EVAL_CASE_SET_PATHS.heldout, "utf8").then((value) => JSON.parse(value) as EvalCase[]),
  readFile("eval/judge-validation-pairs.json", "utf8").then((value) => JSON.parse(value) as Pair[]),
]);
assertDisjointEvalCaseSets({ tuning, heldout });
const cases = [...tuning, ...heldout];
assertJudgeValidationCoversAutoAnswered(cases, pairs);
const byId = new Map(cases.map((item) => [item.id, item]));
const results: Array<{ id: string; expectedJudgedMatch: boolean; reversedJudgedMatch: boolean }> = [];
let next = 0;
async function worker() {
  while (next < pairs.length) {
    const pair = pairs[next++];
    const item = byId.get(pair.id);
    if (!item) throw new Error(`Judge validation pair has no case: ${pair.id}`);
    const [expectedJudgedMatch, reversedJudgedMatch] = await Promise.all([
      judgeConclusionWithCodex({ question: item.question, expectedConclusion: item.expectedConclusion, answerBody: item.expectedConclusion }),
      judgeConclusionWithCodex({ question: item.question, expectedConclusion: item.expectedConclusion, answerBody: pair.reversedConclusion }),
    ]);
    results.push({ id: pair.id, expectedJudgedMatch, reversedJudgedMatch });
  }
}
await Promise.all(Array.from({ length: Math.min(6, pairs.length) }, () => worker()));
results.sort((left, right) => left.id.localeCompare(right.id));
const summary = summarizeJudgeValidation(results);
await mkdir("eval/results", { recursive: true });
await writeFile("eval/results/judge-validation.json", `${JSON.stringify({ generatedAt: new Date().toISOString(), results, summary }, null, 2)}\n`);
console.log(summary);
