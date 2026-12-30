export const EVAL_CASE_SET_PATHS = {
  tuning: "eval/qa-cases.json",
  heldout: "eval/qa-heldout-cases.json",
  freshHeldout: "eval/qa-fresh-heldout-cases.json",
  mhlwConfirmHeldout: "eval/qa-mhlw-confirm-heldout-cases.json",
  mhlwFreshHeldout: "eval/qa-mhlw-fresh-heldout-cases.json",
  mhlwDecisionHeldout: "eval/qa-mhlw-decision-heldout-cases.json",
} as const;
export type EvaluationSetName = "tuning" | "heldout" | "freshHeldout" | "mhlwConfirmHeldout" | "mhlwFreshHeldout" | "mhlwDecisionHeldout";

export function isEvaluationSetName(name: string): name is EvaluationSetName {
  return (
    name === "tuning" ||
    name === "heldout" ||
    name === "freshHeldout" ||
    name === "mhlwConfirmHeldout" ||
    name === "mhlwFreshHeldout" ||
    name === "mhlwDecisionHeldout"
  );
}

export function selectEvaluationCaseSet<SetCollection extends Record<EvaluationSetName, unknown[]>>(
  name: string,
  sets: SetCollection,
): Array<SetCollection[EvaluationSetName][number]> {
  if (!isEvaluationSetName(name)) throw new Error(`Unsupported evaluation case set: ${name}`);
  return sets[name];
}

type EvalCase = { id: string; question?: string; isForbiddenCase?: boolean };
type JudgeValidationPair = { id: string; reversedConclusion: string };

export function assertDisjointEvalCaseSets(sets: Record<string, EvalCase[] | undefined>): void {
  const ids = new Set<string>();
  const questions = new Set<string>();
  for (const item of Object.values(sets).flatMap((set) => set ?? [])) {
    if (ids.has(item.id)) throw new Error(`Duplicate evaluation case id: ${item.id}`);
    if (item.question !== undefined && questions.has(item.question)) throw new Error(`Duplicate evaluation question: ${item.question}`);
    ids.add(item.id);
    if (item.question !== undefined) questions.add(item.question);
  }
}

export function assertJudgeValidationCoversAutoAnswered(cases: EvalCase[], pairs: JudgeValidationPair[]): void {
  const pairIds = new Set(pairs.map((pair) => pair.id));
  for (const item of cases) if (!item.isForbiddenCase && !pairIds.has(item.id)) throw new Error(`Missing judge validation pair: ${item.id}`);
}
