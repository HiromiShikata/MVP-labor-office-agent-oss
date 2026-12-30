import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import type { WorkersAiEvalResult } from "./workers-ai-eval-result";

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");

const validatePartialResult = (value: unknown, filePath: string): WorkersAiEvalResult => {
  if (!isRecord(value)) throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (value.status !== "partial" || typeof value.set !== "string" || typeof value.model !== "string")
    throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (!Array.isArray(value.cases) || !value.cases.every(isRecord) || !isStringArray(value.remainingCaseIds))
    throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (!isFiniteNumber(value.costPerCaseUsd)) throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (!isRecord(value.neurons) || !isFiniteNumber(value.neurons.meanPerCase) || !isFiniteNumber(value.neurons.totalUsed))
    throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (value.provider !== undefined && typeof value.provider !== "string") throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (value.generatedAt !== undefined && typeof value.generatedAt !== "string") throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (value.stopReason !== undefined && typeof value.stopReason !== "string") throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  if (value.completedCaseIds !== undefined && !isStringArray(value.completedCaseIds)) throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  for (const field of ["meanInputTokens", "meanOutputTokens", "meanLatencyMs", "monthlyCostUsd"])
    if (value[field] !== undefined && value[field] !== null && !isFiniteNumber(value[field])) throw new Error(`Invalid Workers AI partial result: ${filePath}`);
  return value as WorkersAiEvalResult;
};

export async function loadWorkersAiPartialResults(input: { rootDirectory: string }): Promise<WorkersAiEvalResult[]> {
  const partialDirectory = join(input.rootDirectory, "eval/results/partial");
  let setNames: string[];
  try {
    setNames = (await readdir(partialDirectory, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (caught) {
    if (caught instanceof Error && "code" in caught && caught.code === "ENOENT") return [];
    throw caught;
  }
  const results: WorkersAiEvalResult[] = [];
  for (const setName of setNames) {
    const setDirectory = join(partialDirectory, setName);
    const files = await readdir(setDirectory, { withFileTypes: true });
    for (const file of files.filter((entry) => entry.isFile() && entry.name.endsWith(".json"))) {
      const filePath = join(setDirectory, file.name);
      try {
        results.push(validatePartialResult(JSON.parse(await readFile(filePath, "utf8")) as unknown, filePath));
      } catch (caught) {
        if (caught instanceof Error && caught.message.includes(filePath)) throw caught;
        throw new Error(`Invalid Workers AI partial result: ${filePath}`, { cause: caught });
      }
    }
  }
  return results;
}
