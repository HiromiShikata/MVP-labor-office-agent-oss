import { readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { D1EvidenceRepository } from "./D1EvidenceRepository";

type SqlitePreparedStatement = { all(...parameters: unknown[]): unknown[]; get(...parameters: unknown[]): unknown; run(...parameters: unknown[]): unknown };
type SqliteDatabase = { exec(sql: string): void; prepare(sql: string): SqlitePreparedStatement; close(): void };
const requireFromTest = createRequire(import.meta.url);
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
const migrationsDirectory = fileURLToPath(new URL("../../../migrations", import.meta.url));

function createMigratedD1(): { database: SqliteDatabase; d1: D1Database } {
  const database = new DatabaseSync(":memory:");
  for (const name of readdirSync(migrationsDirectory)
    .filter((name) => name.endsWith(".sql"))
    .sort())
    database.exec(readFileSync(`${migrationsDirectory}/${name}`, "utf8"));
  const d1 = {
    prepare(sql: string) {
      let parameters: unknown[] = [];
      const statement = {
        bind(...values: unknown[]) {
          parameters = values;
          return statement;
        },
        async all<T>() {
          return { results: database.prepare(sql).all(...parameters) as T[] };
        },
        async first<T>() {
          return (database.prepare(sql).get(...parameters) as T | undefined) ?? null;
        },
      };
      return statement;
    },
  } as unknown as D1Database;
  return { database, d1 };
}

describe("D1EvidenceRepository", () => {
  let database: SqliteDatabase;
  let d1: D1Database;

  beforeAll(() => {
    ({ database, d1 } = createMigratedD1());
  });

  beforeEach(() => {
    database.exec("DELETE FROM evidence");
  });

  afterAll(() => {
    database.close();
  });

  it("maps evidence columns, searches through evidence_fts, filters kind, orders, paginates, and counts all matches", async () => {
    const insert = database.prepare(
      "INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    insert.run("evidence-z", "law", "Alpha law", "Article 2", "https://example.test/z", "v2", "2026-01-02", null, "2026-01-03", "i37044uniqueterm leave rule");
    insert.run("evidence-a", "law", "Alpha law", "Article 1", "https://example.test/a", "v1", "2026-01-01", null, "2026-01-03", "i37044uniqueterm leave rule");
    insert.run(
      "evidence-g",
      "guidance",
      "Beta guidance",
      "Section 1",
      "https://example.test/g",
      "v1",
      "2026-01-01",
      null,
      "2026-01-03",
      "i37044uniqueterm leave guidance",
    );
    const repository = new D1EvidenceRepository(d1);

    await expect(repository.list({ query: "i37044uniqueterm", kind: "law", limit: 1, offset: 0 })).resolves.toEqual({
      records: [expect.objectContaining({ id: "evidence-a", title: "Alpha law", effectiveOn: "2026-01-01" })],
      total: 2,
    });
    await expect(repository.list({ query: "i37044uniqueterm", kind: "law", limit: 1, offset: 1 })).resolves.toEqual({
      records: [expect.objectContaining({ id: "evidence-z", sourceUrl: "https://example.test/z", sourceVersion: "v2" })],
      total: 2,
    });
    await expect(repository.find("evidence-a")).resolves.toEqual(
      expect.objectContaining({ id: "evidence-a", body: "i37044uniqueterm leave rule", locator: "Article 1" }),
    );
    await expect(repository.find("unknown")).resolves.toBeNull();
  });
});

describe("D1EvidenceRepository id lookup", () => {
  it("returns the requested evidence projections and an empty result for no ids", async () => {
    const { database, d1 } = createMigratedD1();
    database
      .prepare("INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES(?,?,?,?,?,?,?,?,?,?)")
      .run("id-lookup", "law", "Lookup law", "第1条", "https://example.test/law", "v1", null, null, "2026-12-31", "本文");
    const repository = new D1EvidenceRepository(d1);
    expect(await repository.findByIds([])).toEqual([]);
    await expect(repository.findByIds(["id-lookup"])).resolves.toEqual([
      { id: "id-lookup", title: "Lookup law", locator: "第1条", sourceUrl: "https://example.test/law" },
    ]);
    database.close();
  });
});
