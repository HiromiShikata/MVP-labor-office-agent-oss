import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { readWorkersAiLedger, writeWorkersAiLedger } from "./workers-ai-ledger-store";

const todayUtc = "2026-12-22";
const createDirectory = async () => mkdtemp(join(tmpdir(), "workers-ai-ledger-store-"));

describe("readWorkersAiLedger", () => {
  it("returns an empty ledger when the file is missing", async () => {
    const directory = await createDirectory();
    const ledgerPath = join(directory, "missing", "ledger.json");

    try {
      await expect(readWorkersAiLedger({ ledgerPath, todayUtc })).resolves.toEqual({
        utcDate: todayUtc,
        usedNeurons: 0,
        completed: {},
      });
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("round-trips a ledger with a record and neurons", async () => {
    const directory = await createDirectory();
    const ledgerPath = join(directory, "nested", "directory", "ledger.json");
    const ledger = {
      utcDate: todayUtc,
      usedNeurons: 1200,
      completed: { "case-a": { record: { score: 0.75 }, neurons: 1200 } },
    };

    try {
      await writeWorkersAiLedger({ ledgerPath, ledger });

      await expect(readWorkersAiLedger<{ score: number }>({ ledgerPath, todayUtc })).resolves.toEqual(ledger);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it("rejects invalid JSON with the ledger path", async () => {
    const directory = await createDirectory();
    const ledgerPath = join(directory, "ledger.json");

    try {
      await writeFile(ledgerPath, "not json");

      await expect(readWorkersAiLedger({ ledgerPath, todayUtc })).rejects.toThrow(ledgerPath);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });

  it.each([
    { name: "missing utcDate", ledger: { usedNeurons: 0, completed: {} } },
    { name: "usedNeurons is a string", ledger: { utcDate: todayUtc, usedNeurons: "0", completed: {} } },
    { name: "completed is an array", ledger: { utcDate: todayUtc, usedNeurons: 0, completed: [] } },
  ])("rejects a ledger whose $name and includes the ledger path", async ({ ledger }) => {
    const directory = await createDirectory();
    const ledgerPath = join(directory, "ledger.json");

    try {
      await writeFile(ledgerPath, JSON.stringify(ledger));

      await expect(readWorkersAiLedger({ ledgerPath, todayUtc })).rejects.toThrow(ledgerPath);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});

describe("writeWorkersAiLedger", () => {
  it("creates parent directories and writes a trailing newline", async () => {
    const directory = await createDirectory();
    const ledgerPath = join(directory, "nested", "directory", "ledger.json");
    const ledger = { utcDate: todayUtc, usedNeurons: 0, completed: {} };

    try {
      await writeWorkersAiLedger({ ledgerPath, ledger });

      const stored = await readFile(ledgerPath, "utf8");
      expect(stored).toBe(`${JSON.stringify(ledger)}\n`);
    } finally {
      await rm(directory, { recursive: true, force: true });
    }
  });
});
