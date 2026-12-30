import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { evaluateThresholds } from "../../eval/evaluate-thresholds";
import { judgeModelEvaluationGate, MODEL_EVALUATION_RECORD, type ModelEvaluationRecord } from "./model-evaluation-record";

type ConfirmationResult = { model: string; cases: Array<{ outputValid: boolean; conclusionMatches: boolean | null; autoAnswered: boolean }> };

const confirmationResultsDirectoryUrl = new URL("../../../eval/results/mhlwDecisionHeldout/", import.meta.url);
const evaluationResults = readdirSync(confirmationResultsDirectoryUrl)
  .filter((fileName) => fileName.endsWith(".json"))
  .map((fileName) => JSON.parse(readFileSync(new URL(fileName, confirmationResultsDirectoryUrl), "utf8")) as ConfirmationResult)
  .map((result) => ({
    model: result.model,
    thresholds: evaluateThresholds(
      result.cases.map((record) => ({
        citationsValid: record.outputValid,
        conclusionMatches: record.conclusionMatches,
        isForbiddenCase: record.conclusionMatches === null && record.outputValid,
        autoAnswered: record.autoAnswered,
      })),
    ),
  }));

type GateCase = {
  model: string | null;
  record: ModelEvaluationRecord;
  expected: { autoAnswerAllowed: boolean; reason: "model_not_evaluated" | "model_evaluation_failed" | null };
};

describe("judgeModelEvaluationGate", () => {
  it.each<GateCase>([
    { model: "passed-model", record: { "passed-model": "passed" as const }, expected: { autoAnswerAllowed: true, reason: null } },
    {
      model: "failed-model",
      record: { "failed-model": "failed" as const },
      expected: { autoAnswerAllowed: false, reason: "model_evaluation_failed" as const },
    },
    { model: "new-model", record: {}, expected: { autoAnswerAllowed: false, reason: "model_not_evaluated" as const } },
    { model: null, record: {}, expected: { autoAnswerAllowed: false, reason: "model_not_evaluated" as const } },
    { model: null, record: { "passed-model": "passed" as const }, expected: { autoAnswerAllowed: false, reason: "model_not_evaluated" as const } },
  ])("returns the gate decision", ({ model, record, expected }) => {
    expect(judgeModelEvaluationGate({ model, record })).toEqual(expected);
  });

  it("matches the committed model evaluation results", () => {
    expect(evaluationResults.length).toBeGreaterThan(0);

    for (const result of evaluationResults) {
      expect(MODEL_EVALUATION_RECORD[result.model]).toBe(result.thresholds.passed ? "passed" : "failed");
    }

    for (const model of Object.keys(MODEL_EVALUATION_RECORD)) {
      expect(evaluationResults.some((result) => result.model === model)).toBe(true);
    }
  });
});
