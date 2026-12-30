import { execFile as execFileCallback } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

export const CONCLUSION_JUDGE_ARGUMENTS = [
  "exec",
  "-m",
  "gpt-5.6-luna",
  "-c",
  'model_reasoning_effort="medium"',
  "-s",
  "read-only",
  "--skip-git-repo-check",
  "-",
];
const execFile = promisify(execFileCallback);

export function buildConclusionJudgePrompt(input: { question: string; expectedConclusion: string; answerBody: string }): string {
  return [
    "Compare the answer's conclusion with the expected conclusion for the question.",
    'Return exactly one JSON object of the form {"match":true} or {"match":false} and no other answer.',
    `QUESTION: ${input.question}`,
    `EXPECTED CONCLUSION: ${input.expectedConclusion}`,
    `ANSWER: ${input.answerBody}`,
  ].join("\n");
}

export function parseConclusionJudgeOutput(output: string): boolean {
  const matches = [...output.matchAll(/\{\s*"match"\s*:\s*(true|false)\s*\}/g)];
  const last = matches.at(-1);
  if (!last) throw new Error("Codex conclusion judge output has no match object");
  return last[1] === "true";
}

type Executor = (args: string[], stdin: string) => Promise<string>;

async function executeCodex(args: string[], stdin: string): Promise<string> {
  const workingDirectory = await mkdtemp(join(tmpdir(), "consultation-conclusion-judge-"));
  try {
    const child = execFile("codex", args, { cwd: workingDirectory });
    child.child.stdin?.end(stdin);
    return (await child).stdout;
  } finally {
    await rm(workingDirectory, { recursive: true, force: true });
  }
}

export async function judgeConclusionWithCodex(
  input: { question: string; expectedConclusion: string; answerBody: string },
  executor: Executor = executeCodex,
): Promise<boolean> {
  return parseConclusionJudgeOutput(await executor(CONCLUSION_JUDGE_ARGUMENTS, buildConclusionJudgePrompt(input)));
}
