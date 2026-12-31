import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { loadWorkersAiPartialResults } from "./workers-ai-partial-results";

const validPartialResult = (set: string) => ({
  status: "partial",
  set,
  model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  cases: [],
  remainingCaseIds: [],
  costPerCaseUsd: 0.001,
  neurons: { meanPerCase: 700, totalUsed: 700 },
});

const missingSetResult = validPartialResult("mhlwDecisionHeldout");
delete (missingSetResult as { set?: string }).set;

const createRootDirectory = async () => mkdtemp(join(tmpdir(), "workers-ai-partial-results-"));

describe("loadWorkersAiPartialResults", () => {
  it("returns an empty array when the partial results directory is missing", async () => {
    const rootDirectory = await createRootDirectory();

    try {
      await expect(loadWorkersAiPartialResults({ rootDirectory })).resolves.toEqual([]);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });

  it("loads one valid partial result", async () => {
    const rootDirectory = await createRootDirectory();
    const set = "mhlwDecisionHeldout";
    const filePath = join(rootDirectory, "eval/results/partial", set, "result.json");

    try {
      await mkdir(join(rootDirectory, "eval/results/partial", set), { recursive: true });
      await writeFile(filePath, JSON.stringify(validPartialResult(set)));

      const results = await loadWorkersAiPartialResults({ rootDirectory });

      expect(results).toHaveLength(1);
      expect(results[0].status).toBe("partial");
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });

  it("loads one result from each set in ascending set-name order", async () => {
    const rootDirectory = await createRootDirectory();
    const sets = ["zSet", "aSet"];

    try {
      for (const set of sets) {
        const setDirectory = join(rootDirectory, "eval/results/partial", set);
        await mkdir(setDirectory, { recursive: true });
        await writeFile(join(setDirectory, "result.json"), JSON.stringify(validPartialResult(set)));
      }

      const results = await loadWorkersAiPartialResults({ rootDirectory });

      expect(results.map((result) => result.set)).toEqual(["aSet", "zSet"]);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });

  it("rejects invalid JSON with the file path", async () => {
    const rootDirectory = await createRootDirectory();
    const filePath = join(rootDirectory, "eval/results/partial/mhlwDecisionHeldout/result.json");

    try {
      await mkdir(join(rootDirectory, "eval/results/partial/mhlwDecisionHeldout"), { recursive: true });
      await writeFile(filePath, "not json");

      await expect(loadWorkersAiPartialResults({ rootDirectory })).rejects.toThrow(filePath);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });

  it.each([
    { name: "missing set", result: missingSetResult },
    { name: "other status", result: { ...validPartialResult("mhlwDecisionHeldout"), status: "other" } },
    { name: "cases is not an array", result: { ...validPartialResult("mhlwDecisionHeldout"), cases: {} } },
    { name: "neurons is missing totalUsed", result: { ...validPartialResult("mhlwDecisionHeldout"), neurons: { meanPerCase: 700 } } },
  ])("rejects JSON with $name and includes the file path", async ({ result }) => {
    const rootDirectory = await createRootDirectory();
    const filePath = join(rootDirectory, "eval/results/partial/mhlwDecisionHeldout/result.json");

    try {
      await mkdir(join(rootDirectory, "eval/results/partial/mhlwDecisionHeldout"), { recursive: true });
      await writeFile(filePath, JSON.stringify(result));

      await expect(loadWorkersAiPartialResults({ rootDirectory })).rejects.toThrow(filePath);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });

  it("ignores non-JSON files in a set directory", async () => {
    const rootDirectory = await createRootDirectory();
    const set = "mhlwDecisionHeldout";
    const setDirectory = join(rootDirectory, "eval/results/partial", set);

    try {
      await mkdir(setDirectory, { recursive: true });
      await writeFile(join(setDirectory, "result.json"), JSON.stringify(validPartialResult(set)));
      await writeFile(join(setDirectory, "README.txt"), "ignored");

      const results = await loadWorkersAiPartialResults({ rootDirectory });

      expect(results).toHaveLength(1);
      expect(results[0].set).toBe(set);
    } finally {
      await rm(rootDirectory, { recursive: true, force: true });
    }
  });
});
