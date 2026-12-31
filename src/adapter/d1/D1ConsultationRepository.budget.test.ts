import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1ConsultationRepository } from "./D1ConsultationRepository";

type SqlitePreparedStatement = { get(...parameters: unknown[]): unknown; run(...parameters: unknown[]): unknown };
type SqliteDatabase = {
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): SqlitePreparedStatement;
  close(): void;
};
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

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
        async all<T>() {
          return { results: [] as T[] };
        },
        async run() {
          database.prepare(sql).run(...parameters);
          return { success: true };
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

const DAY = "2026-12-20";
describe("D1ConsultationRepository Workers AI reservation", () => {
  it("lets only one of two simultaneous reservations take the last of the daily Workers AI budget", async () => {
    const { database, d1 } = createMigratedD1();
    const repository = new D1ConsultationRepository(d1);
    const results = await Promise.all([repository.reserveNeurons(DAY, 60, 100), repository.reserveNeurons(DAY, 60, 100)]);
    expect(results.sort()).toEqual([false, true]);
    expect(database.prepare("SELECT neurons AS used FROM ai_usage WHERE day=?").get(DAY)).toEqual({ used: 60 });
    database.close();
  });
});
