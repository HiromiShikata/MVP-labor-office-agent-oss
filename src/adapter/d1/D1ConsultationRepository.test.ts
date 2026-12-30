import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1ConsultationRepository } from "./D1ConsultationRepository";

type SqlitePreparedStatement = {
  get(...parameters: unknown[]): unknown;
  run(...parameters: unknown[]): unknown;
};
type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): SqlitePreparedStatement;
  close(): void;
};
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

function createMigratedD1(): { database: SqliteDatabase; d1: D1Database } {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  const d1 = {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async first<T>() {
          return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
        },
        async run() {
          const result = database.prepare(sql).run(...parameters) as { changes: number };
          return { success: true, meta: { changes: result.changes } };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1ConsultationRepository Anthropic usage", () => {
  it("returns zero for an unknown day and adds reservations through upsert", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await expect(repository.findUsedAnthropicMicroUsd("2026-12-20")).resolves.toBe(0);
    database.prepare("INSERT INTO ai_usage(day,neurons) VALUES (?, ?)").run("2026-12-20", 0);
    await repository.recordUsedAnthropicMicroUsd("2026-12-20", 4000);
    await repository.recordUsedAnthropicMicroUsd("2026-12-20", 6000);

    await expect(repository.findUsedAnthropicMicroUsd("2026-12-20")).resolves.toBe(10000);
    await expect(repository.findUsedAnthropicMicroUsd("2026-12-21")).resolves.toBe(0);
    database.close();
  });
});

describe("D1ConsultationRepository Neuron reservations", () => {
  it("reserves a call only when the day's total stays within the limit, and reports the outcome", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await expect(repository.reserveNeurons("2026-12-20", 101, 10000)).resolves.toBe(true);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(101);
    await expect(repository.reserveNeurons("2026-12-20", 9900, 10000)).resolves.toBe(false);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(101);
    await expect(repository.reserveNeurons("2026-12-20", 9899, 10000)).resolves.toBe(true);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(10000);
    database.close();
  });

  it("settles a reservation to the actual Neurons with a signed adjustment", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);

    await repository.reserveNeurons("2026-12-20", 101, 10000);
    await repository.recordUsedNeurons("2026-12-20", -80);
    await expect(repository.findUsedNeurons("2026-12-20")).resolves.toBe(21);
    database.close();
  });
});
