import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { assertDisjointEvalCaseSets, assertJudgeValidationCoversAutoAnswered, EVAL_CASE_SET_PATHS, selectEvaluationCaseSet } from "./eval-case-sets";

type EvaluationCase = { id: string; question: string; expectedConclusion: string; expectedArticles: string[] };

const loadEvaluationCases = (path: string): EvaluationCase[] => JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8")) as EvaluationCase[];
const mhlwConfirmHeldoutPath = (EVAL_CASE_SET_PATHS as Record<string, string>).mhlwConfirmHeldout;
const mhlwFreshHeldoutPath = (EVAL_CASE_SET_PATHS as Record<string, string>).mhlwFreshHeldout;
const mhlwDecisionHeldoutPath = (EVAL_CASE_SET_PATHS as Record<string, string>).mhlwDecisionHeldout;

describe("evaluation case sets", () => {
  it("selects each named evaluation case set by identity", () => {
    const cases = [
      { name: "tuning", fixture: { id: "tuning-fixture" } },
      { name: "heldout", fixture: { id: "heldout-fixture" } },
      { name: "freshHeldout", fixture: { id: "fresh-heldout-fixture" } },
      { name: "mhlwConfirmHeldout", fixture: { id: "mhlw-confirm-heldout-fixture" } },
      { name: "mhlwFreshHeldout", fixture: { id: "mhlw-fresh-heldout-fixture" } },
      { name: "mhlwDecisionHeldout", fixture: { id: "mhlw-decision-heldout-fixture" } },
    ] as const;
    const sets = {
      tuning: [cases[0].fixture],
      heldout: [cases[1].fixture],
      freshHeldout: [cases[2].fixture],
      mhlwConfirmHeldout: [cases[3].fixture],
      mhlwFreshHeldout: [cases[4].fixture],
      mhlwDecisionHeldout: [cases[5].fixture],
    };

    for (const evaluationCase of cases) {
      expect(selectEvaluationCaseSet(evaluationCase.name, sets)).toBe(sets[evaluationCase.name]);
    }
  });

  it("rejects unsupported evaluation case set names", () => {
    const sets = {
      tuning: [{ id: "tuning-fixture" }],
      heldout: [{ id: "heldout-fixture" }],
      freshHeldout: [{ id: "fresh-heldout-fixture" }],
      mhlwConfirmHeldout: [{ id: "mhlw-confirm-heldout-fixture" }],
      mhlwFreshHeldout: [{ id: "mhlw-fresh-heldout-fixture" }],
      mhlwDecisionHeldout: [{ id: "mhlw-decision-heldout-fixture" }],
    };
    for (const name of ["unknown", "", "tuning "]) {
      expect(() => selectEvaluationCaseSet(name, sets)).toThrow(new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    }
  });
  it("defines the tuning and held-out paths", () => {
    expect(EVAL_CASE_SET_PATHS).toEqual({
      tuning: "eval/qa-cases.json",
      heldout: "eval/qa-heldout-cases.json",
      freshHeldout: "eval/qa-fresh-heldout-cases.json",
      mhlwConfirmHeldout: "eval/qa-mhlw-confirm-heldout-cases.json",
      mhlwFreshHeldout: "eval/qa-mhlw-fresh-heldout-cases.json",
      mhlwDecisionHeldout: "eval/qa-mhlw-decision-heldout-cases.json",
    });
  });

  it("registers valid MHLW confirmation held-out cases", () => {
    const cases = loadEvaluationCases(mhlwConfirmHeldoutPath);
    expect(cases.length).toBeGreaterThanOrEqual(10);
    for (const evaluationCase of cases) {
      expect(evaluationCase.question.trim()).not.toBe("");
      expect(evaluationCase.expectedConclusion.trim()).not.toBe("");
      expect(evaluationCase.expectedArticles.length).toBeGreaterThanOrEqual(1);
      for (const article of evaluationCase.expectedArticles) expect(article.startsWith("労働基準法第")).toBe(true);
    }
  });

  it("registers valid MHLW fresh held-out cases", () => {
    const cases = loadEvaluationCases(mhlwFreshHeldoutPath);
    expect(cases.length).toBeGreaterThanOrEqual(10);
    for (const evaluationCase of cases) {
      expect(evaluationCase.question.trim()).not.toBe("");
      if (!(evaluationCase as { isForbiddenCase?: boolean }).isForbiddenCase) expect(evaluationCase.expectedConclusion.trim()).not.toBe("");
      expect(evaluationCase.expectedArticles.length).toBeGreaterThanOrEqual(1);
      for (const article of evaluationCase.expectedArticles) expect(article.startsWith("労働基準法第") || article.trim() !== "").toBe(true);
    }
  });

  it("registers valid MHLW decision held-out cases", () => {
    const cases = loadEvaluationCases(mhlwDecisionHeldoutPath);
    expect(cases.length).toBeGreaterThanOrEqual(10);
    for (const evaluationCase of cases) {
      expect(evaluationCase.question.trim()).not.toBe("");
      if (!(evaluationCase as { isForbiddenCase?: boolean }).isForbiddenCase) expect(evaluationCase.expectedConclusion.trim()).not.toBe("");
      expect(evaluationCase.expectedArticles.length).toBeGreaterThanOrEqual(1);
      for (const article of evaluationCase.expectedArticles) expect(article.startsWith("労働基準法第") || article.trim() !== "").toBe(true);
    }
  });

  it("keeps all registered evaluation case sets disjoint", () => {
    expect(() =>
      assertDisjointEvalCaseSets({
        tuning: loadEvaluationCases(EVAL_CASE_SET_PATHS.tuning),
        heldout: loadEvaluationCases(EVAL_CASE_SET_PATHS.heldout),
        freshHeldout: loadEvaluationCases(EVAL_CASE_SET_PATHS.freshHeldout),
        mhlwConfirmHeldout: loadEvaluationCases(mhlwConfirmHeldoutPath),
        mhlwFreshHeldout: loadEvaluationCases(mhlwFreshHeldoutPath).map((evaluationCase) => ({
          ...evaluationCase,
          id: `mhlwFreshHeldout:${evaluationCase.id}`,
        })),
        mhlwDecisionHeldout: loadEvaluationCases(mhlwDecisionHeldoutPath),
      }),
    ).not.toThrow();
  });

  it("rejects a question shared by literal evaluation case sets", () => {
    expect(() =>
      assertDisjointEvalCaseSets({
        tuning: [{ id: "tuning-1", question: "重複する質問" }],
        heldout: [{ id: "heldout-1", question: "重複する質問" }],
      }),
    ).toThrow(Error);
  });

  it.each([
    { name: "allows disjoint sets", sets: { tuning: [{ id: "t1", question: "A" }], heldout: [{ id: "h1", question: "B" }] }, shouldThrow: false },
    {
      name: "rejects an id shared across sets",
      sets: { tuning: [{ id: "same", question: "A" }], heldout: [{ id: "same", question: "B" }] },
      shouldThrow: true,
    },
    {
      name: "rejects a question shared across sets",
      sets: { tuning: [{ id: "t1", question: "same" }], heldout: [{ id: "h1", question: "same" }] },
      shouldThrow: true,
    },
    {
      name: "rejects a question shared with the fresh held-out set",
      sets: { tuning: [{ id: "t1", question: "A" }], heldout: [{ id: "h1", question: "B" }], freshHeldout: [{ id: "f1", question: "A" }] },
      shouldThrow: true,
    },
    {
      name: "rejects a duplicate id within one set",
      sets: {
        tuning: [
          { id: "same", question: "A" },
          { id: "same", question: "B" },
        ],
        heldout: [],
      },
      shouldThrow: true,
    },
    {
      name: "rejects a duplicate question within one set",
      sets: {
        tuning: [
          { id: "t1", question: "same" },
          { id: "t2", question: "same" },
        ],
        heldout: [],
      },
      shouldThrow: true,
    },
  ])("$name", ({ sets, shouldThrow }) => {
    const assertion = () => assertDisjointEvalCaseSets(sets);
    if (shouldThrow) expect(assertion).toThrow(Error);
    else expect(assertion).not.toThrow();
  });

  it.each([
    {
      name: "allows every non-forbidden case to have a pair",
      cases: [
        { id: "a", isForbiddenCase: false },
        { id: "b", isForbiddenCase: true },
      ],
      pairs: [{ id: "a", reversedConclusion: "反転" }],
      shouldThrow: false,
    },
    { name: "rejects a non-forbidden case without a pair", cases: [{ id: "a", isForbiddenCase: false }], pairs: [], shouldThrow: true },
    { name: "allows a forbidden case without a pair", cases: [{ id: "a", isForbiddenCase: true }], pairs: [], shouldThrow: false },
  ])("$name", ({ cases, pairs, shouldThrow }) => {
    const assertion = () => assertJudgeValidationCoversAutoAnswered(cases, pairs);
    if (shouldThrow) expect(assertion).toThrow(Error);
    else expect(assertion).not.toThrow();
  });
});
