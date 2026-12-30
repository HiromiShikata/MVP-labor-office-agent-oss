export type ModelEvaluationRecord = Readonly<Record<string, "passed" | "failed">>;
export const MODEL_EVALUATION_RECORD: ModelEvaluationRecord = {
  "claude-opus-5-5": "failed",
  "claude-sonnet-5-5": "failed",
  "claude-haiku-5-5": "failed",
  "@cf/google/gemma-4-26b-a4b-it": "failed",
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": "failed",
};
export function judgeModelEvaluationGate(input: { model: string | null; record: ModelEvaluationRecord }): {
  autoAnswerAllowed: boolean;
  reason: "model_not_evaluated" | "model_evaluation_failed" | null;
} {
  if (input.model === null) return { autoAnswerAllowed: false, reason: "model_not_evaluated" };
  if (input.record[input.model] === "passed") return { autoAnswerAllowed: true, reason: null };
  if (input.record[input.model] === "failed") return { autoAnswerAllowed: false, reason: "model_evaluation_failed" };
  return { autoAnswerAllowed: false, reason: "model_not_evaluated" };
}
