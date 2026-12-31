import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { migratedDatabaseImageBefore } from "./migrated-database-template";

type SqliteDatabase = {
  exec(sql: string): void;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  prepare(sql: string): { all(): Array<{ id: string; locator: string | null }> };
  close(): void;
};

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };

describe("migration 0040 law locator branch article", () => {
  it("rewrites old law locators once and preserves controls", () => {
    const database = new DatabaseSync(":memory:");
    database.deserialize(migratedDatabaseImageBefore("0040_law_locator_branch_article.sql"));
    database.exec("DELETE FROM evidence");
    const migrationsDirectory = fileURLToPath(new URL("../migrations", import.meta.url));

    const cases = [
      { id: "old-24-3-paragraph", kind: "law", locator: "第24の3条第3項", expected: "第24条の3第3項" },
      { id: "old-24-3-article", kind: "law", locator: "第24の3条", expected: "第24条の3" },
      { id: "old-24-3-2-paragraph", kind: "law", locator: "第24の3の2条第1項", expected: "第24条の3の2第1項" },
      { id: "plain-law", kind: "law", locator: "第24条第3項", expected: "第24条第3項" },
      { id: "supplementary-law", kind: "law", locator: "附則第136条", expected: "附則第136条" },
      { id: "old-non-law", kind: "manual", locator: "第24の3条第3項", expected: "第24の3条第3項" },
    ];
    for (const testCase of cases) {
      database.exec(
        `INSERT INTO evidence (id, kind, title, locator, source_url, source_version, fetched_at, body) VALUES ('${testCase.id}', '${testCase.kind}', 'test', '${testCase.locator}', 'https://example.invalid', 'test', '2026-12-29T00:00:00Z', 'test')`,
      );
    }

    const migration = readFileSync(`${migrationsDirectory}/0040_law_locator_branch_article.sql`, "utf8");
    database.exec(migration);
    const afterFirstRun = database
      .prepare("SELECT id, locator FROM evidence WHERE id LIKE 'old-%' OR id IN ('plain-law', 'supplementary-law', 'old-non-law') ORDER BY id")
      .all();
    expect(afterFirstRun).toEqual(cases.map(({ id, expected }) => ({ id, locator: expected })).sort((left, right) => left.id.localeCompare(right.id)));

    database.exec(migration);
    const afterSecondRun = database
      .prepare("SELECT id, locator FROM evidence WHERE id LIKE 'old-%' OR id IN ('plain-law', 'supplementary-law', 'old-non-law') ORDER BY id")
      .all();
    expect(afterSecondRun).toEqual(afterFirstRun);
    database.close();
  });
});
