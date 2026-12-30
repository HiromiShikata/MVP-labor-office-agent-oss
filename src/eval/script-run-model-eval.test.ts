import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const executeFile = promisify(execFile);
const worktreeDirectory = process.cwd();
const scriptPath = `${worktreeDirectory}/scripts/run-model-eval.ts`;
const tsxPath = `${worktreeDirectory}/node_modules/.bin/tsx`;

describe("run-model-eval script", () => {
  const cases = [
    {
      name: "rejects an unsupported provider before loading evaluation inputs",
      arguments: ["--provider", "unsupported-provider", "--model", "test-model"],
      expectedError: "--provider must be claude-cli, workers-ai, or workers-ai-binding",
    },
    {
      name: "rejects an empty model before creating a provider",
      arguments: ["--provider", "workers-ai", "--model", ""],
      expectedError: "--model is required",
    },
  ];

  it.each(cases)(
    "$name",
    async ({ arguments: scriptArguments, expectedError }) => {
      const result = await executeFile(tsxPath, [scriptPath, ...scriptArguments], { cwd: worktreeDirectory }).catch((error: unknown) => error);

      expect(result).toMatchObject({
        code: 1,
        stderr: expect.stringContaining(expectedError),
      });
    },
    30000,
  );
});
