import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { emptyWorkersAiEvalLedger, type WorkersAiEvalLedger } from "./workers-ai-eval-run-plan";

const isRecord = (value: unknown): value is Record<string, unknown> => value !== null && typeof value === "object" && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

const validateLedger = <LedgerRecord>(value: unknown, ledgerPath: string): WorkersAiEvalLedger<LedgerRecord> => {
  if (!isRecord(value) || typeof value.utcDate !== "string" || !isFiniteNumber(value.usedNeurons) || !isRecord(value.completed))
    throw new Error(`Invalid Workers AI ledger: ${ledgerPath}`);
  for (const entry of Object.values(value.completed)) {
    if (!isRecord(entry) || !isFiniteNumber(entry.neurons) || !("record" in entry)) throw new Error(`Invalid Workers AI ledger: ${ledgerPath}`);
  }
  return value as WorkersAiEvalLedger<LedgerRecord>;
};

export async function readWorkersAiLedger<LedgerRecord = unknown>(input: { ledgerPath: string; todayUtc: string }): Promise<WorkersAiEvalLedger<LedgerRecord>> {
  try {
    return validateLedger(JSON.parse(await readFile(input.ledgerPath, "utf8")) as unknown, input.ledgerPath);
  } catch (caught) {
    if (caught instanceof Error && "code" in caught && caught.code === "ENOENT") return emptyWorkersAiEvalLedger<LedgerRecord>(input.todayUtc);
    if (caught instanceof Error && caught.message.includes(input.ledgerPath)) throw caught;
    throw new Error(`Invalid Workers AI ledger: ${input.ledgerPath}`, { cause: caught });
  }
}

export async function writeWorkersAiLedger<LedgerRecord>(input: { ledgerPath: string; ledger: WorkersAiEvalLedger<LedgerRecord> }): Promise<void> {
  validateLedger(input.ledger, input.ledgerPath);
  await mkdir(dirname(input.ledgerPath), { recursive: true });
  await writeFile(input.ledgerPath, `${JSON.stringify(input.ledger)}\n`);
}
