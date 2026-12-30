import { describe, expect, it } from "vitest";
import { buildConclusionJudgePrompt, CONCLUSION_JUDGE_ARGUMENTS, judgeConclusionWithCodex, parseConclusionJudgeOutput } from "./codex-conclusion-judge";

const input = { question: "休暇の日数", expectedConclusion: "10日", answerBody: "年次有給休暇は10日です。" };

describe("codex conclusion judge", () => {
  it("uses the required Codex arguments and includes every input in the prompt", async () => {
    expect(CONCLUSION_JUDGE_ARGUMENTS).toEqual([
      "exec",
      "-m",
      "gpt-5.6-luna",
      "-c",
      'model_reasoning_effort="medium"',
      "-s",
      "read-only",
      "--skip-git-repo-check",
      "-",
    ]);
    const prompt = buildConclusionJudgePrompt(input);
    expect(prompt).toContain(input.question);
    expect(prompt).toContain(input.expectedConclusion);
    expect(prompt).toContain(input.answerBody);

    const calls: Array<{ args: string[]; stdin: string }> = [];
    const result = await judgeConclusionWithCodex(input, async (args, stdin) => {
      calls.push({ args, stdin });
      return '{"match": true}';
    });
    expect(result).toBe(true);
    expect(calls).toEqual([{ args: CONCLUSION_JUDGE_ARGUMENTS, stdin: prompt }]);
  });

  it.each([
    { output: '{"match": true}', expected: true },
    { output: '前半 { "match" : false } 後半 {"match": true}', expected: true },
    { output: '{"match": true}\n{"match" : false}', expected: false },
  ])("parses the last match object in $output", ({ output, expected }) => {
    expect(parseConclusionJudgeOutput(output)).toBe(expected);
  });

  it("throws when output has no match object", () => {
    expect(() => parseConclusionJudgeOutput("判定できません")).toThrow(Error);
  });
});
