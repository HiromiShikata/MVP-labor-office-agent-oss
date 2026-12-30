import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import type { ProposedArticle } from "../../domain/consultation/article-proposal";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { buildEvidenceArticleLookup } from "./evidence-article-query";

type SqlitePreparedStatement = {
  all(...parameters: unknown[]): unknown;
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

function migratedDatabase(): SqliteDatabase {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  return database;
}

type EvidenceRow = { id: string; title: string; locator: string | null; source_url: string | null; body: string };

describe("buildEvidenceArticleLookup", () => {
  it("returns null for no article proposals", () => {
    expect(buildEvidenceArticleLookup([])).toBeNull();
  });

  const cases: Array<{ name: string; proposals: ProposedArticle[]; assertions: (rows: EvidenceRow[]) => void }> = [
    {
      name: "matches an article and its numbered paragraphs only in the proposed law",
      proposals: [{ lawTitle: "労働基準法", locator: "第32条" }],
      assertions: (rows) => {
        expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ title: "労働基準法", locator: "第32条" })]));
        expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ title: "労働基準法", locator: "第32条第2項" })]));
        expect(rows.every((row) => row.title === "労働基準法")).toBe(true);
        expect(rows.some((row) => row.title === "労働基準法施行規則")).toBe(false);
      },
    },
    {
      name: "does not treat a shorter article number as a prefix match",
      proposals: [{ lawTitle: "労働基準法", locator: "第3条" }],
      assertions: (rows) => {
        expect(rows.some((row) => row.locator === "第32条")).toBe(false);
        expect(rows.every((row) => row.title === "労働基準法")).toBe(true);
      },
    },
    {
      name: "matches rows for both proposals",
      proposals: [
        { lawTitle: "労働基準法", locator: "第3条" },
        { lawTitle: "労働基準法", locator: "第36条" },
      ],
      assertions: (rows) => {
        expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ title: "労働基準法", locator: "第3条" })]));
        expect(rows).toEqual(expect.arrayContaining([expect.objectContaining({ title: "労働基準法", locator: "第36条" })]));
        expect(rows.every((row) => row.title === "労働基準法")).toBe(true);
      },
    },
  ];

  it.each(cases)("$name", ({ proposals, assertions }) => {
    const database = migratedDatabase();
    const lookup = buildEvidenceArticleLookup(proposals);
    if (lookup === null) throw new Error("expected a lookup");
    const rows = database.prepare(lookup.sql).all(...lookup.params) as EvidenceRow[];
    expect(
      rows.every(
        (row) =>
          Object.hasOwn(row, "id") &&
          Object.hasOwn(row, "title") &&
          Object.hasOwn(row, "locator") &&
          Object.hasOwn(row, "source_url") &&
          Object.hasOwn(row, "body"),
      ),
    ).toBe(true);
    assertions(rows);
    database.close();
  });
});
