import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";

const executeFile = promisify(execFile);
const worktreeDirectory = process.cwd();
const scriptPath = join(worktreeDirectory, "scripts/build-eval-summary.ts");
const tsxPath = join(worktreeDirectory, "node_modules/.bin/tsx");

describe("build-eval-summary script", () => {
  it("writes a summary from fixture results in its working directory", async () => {
    const temporaryDirectory = await mkdtemp(join(tmpdir(), "build-eval-summary-test-"));
    try {
      const resultDirectories = ["tuning", "heldout", "mhlwConfirmHeldout", "freshHeldout", "mhlwFreshHeldout", "mhlwDecisionHeldout"];
      await Promise.all(resultDirectories.map((directory) => mkdir(join(temporaryDirectory, "eval/results", directory), { recursive: true })));
      await writeFile(
        join(temporaryDirectory, "eval/results/judge-validation.json"),
        JSON.stringify({ summary: { expectedJudgedMatchCount: 2, reversedJudgedMatchCount: 1, passed: true } }),
      );
      await writeFile(
        join(temporaryDirectory, "eval/results/retrieval.json"),
        JSON.stringify({
          tuning: { retrievedArticleCount: 4, expectedArticleCount: 5, articleRecall: 0.8 },
          heldout: { retrievedArticleCount: 2, expectedArticleCount: 4, articleRecall: 0.5 },
        }),
      );
      await writeFile(
        join(temporaryDirectory, "eval/results/retrieval-baseline.json"),
        JSON.stringify({ tuning: { retrievedArticleCount: 1, expectedArticleCount: 5 }, heldout: { retrievedArticleCount: 1, expectedArticleCount: 4 } }),
      );
      await writeFile(
        join(temporaryDirectory, "eval/results/article-proposal-cost.json"),
        JSON.stringify({ model: "fixture-model", set: "tuning", meanInputTokens: 100, meanOutputTokens: 20, costPerCaseUsd: 0.01 }),
      );
      await writeFile(
        join(temporaryDirectory, "eval/results/tuning/fixture.json"),
        JSON.stringify({
          provider: "Fixture provider",
          model: "fixture-model",
          set: "tuning",
          cases: [
            { autoAnswered: true, conclusionMatches: true, forbiddenViolation: false, inputTokens: 100, outputTokens: 20, latencyMs: 500, outputValid: true },
          ],
          costPerCaseUsd: 0.02,
        }),
      );

      const execution = await executeFile(tsxPath, [scriptPath], { cwd: temporaryDirectory });
      const summary = await readFile(join(temporaryDirectory, "eval/results/summary.md"), "utf8");
      const resultFiles = await readdir(join(temporaryDirectory, "eval/results"));

      expect(execution).toMatchObject({ stdout: "", stderr: "" });
      expect(summary).toContain("# Evaluation summary");
      expect(summary).toContain("| 2 | 1 | yes |");
      expect(summary).toContain("| tuning | 1/5 (0.2) | 4/5 (0.8) |");
      expect(summary).toContain("| Fixture provider | fixture-model | tuning | 1/1 | 0 | 0 | 0 | 1 | passed | 0.03 | 100 | 20 | 0.5 |");
      expect(resultFiles).toContain("summary.md");
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }, 30000);
});
