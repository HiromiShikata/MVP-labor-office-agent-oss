import { judgeConclusion } from "../../eval/judge-conclusion";
export type EvalConclusionJudgeResult = { outcome: "judged"; matches: boolean };
export const evalConclusionJudge = (input: { expectedConclusion: string; answer: string }): EvalConclusionJudgeResult => ({
  outcome: "judged",
  matches: judgeConclusion({ expectedConclusion: input.expectedConclusion, answerBody: input.answer }),
});
