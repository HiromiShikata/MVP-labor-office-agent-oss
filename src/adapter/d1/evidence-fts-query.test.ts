import { createRequire } from "node:module";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { expandWithStatutoryTerms } from "../../domain/consultation/statutory-term-glossary";
import { migratedDatabaseImage } from "../../migrated-database-template";
import { D1ConsultationRepository } from "./D1ConsultationRepository";
import { buildEvidenceMatchQuery, EVIDENCE_FTS_SQL, EVIDENCE_SEARCH_LIMIT } from "./evidence-fts-query";

const requireFromTest = createRequire(import.meta.url);
type SqlitePreparedStatement = {
  all(...parameters: unknown[]): unknown;
  get(...parameters: unknown[]): unknown;
  run(...parameters: unknown[]): unknown;
};
type SqliteDatabase = {
  exec(sql: string): void;
  prepare(sql: string): SqlitePreparedStatement;
  serialize(): Uint8Array;
  deserialize(image: Uint8Array): void;
  close(): void;
};
const { DatabaseSync } = requireFromTest("node:sqlite") as { DatabaseSync: new (path: string) => SqliteDatabase };
function migratedDatabase(): SqliteDatabase {
  const database = new DatabaseSync(":memory:");
  database.deserialize(migratedDatabaseImage());
  return database;
}

describe("buildEvidenceMatchQuery", () => {
  let sharedDatabase: SqliteDatabase | undefined;
  beforeAll(() => {
    sharedDatabase = migratedDatabase();
  });
  afterAll(() => {
    sharedDatabase?.close();
  });

  it.each([
    ["スタッフの残業", ["労働者", "時間外労働"]],
    ["有給を取りたい", ["年次有給休暇"]],
    ["社内の相談", []],
  ])("expands colloquial terms in %j", (text, expectedTerms) => {
    const expanded = expandWithStatutoryTerms(text);
    expect(expectedTerms.every((term) => expanded.includes(term))).toBe(true);
  });

  it("builds FTS windows from an expanded statutory term", () => {
    expect(buildEvidenceMatchQuery("残業")).toContain('body:"時間外"');
  });

  it.each([
    "",
    "、，()[]{}*^:\\- AND OR NOT NEAR\n😀",
    "年次有給休暇を取得したことを賞与査定でマイナス評価してよいですか。",
    "36協定の締結と届出は必要ですか",
    "あいうえお",
    "ab",
  ])("returns an executable query or null for hostile input %j", (text) => {
    const database = sharedDatabase;
    if (database === undefined) throw new Error("expected the shared database");
    const expression = buildEvidenceMatchQuery(text);
    if (expression === null) expect(database.prepare("SELECT 1").all()).toEqual([{ 1: 1 }]);
    else expect(() => database.prepare(EVIDENCE_FTS_SQL).all(expression)).not.toThrow();
  });

  it("keeps at most 80 windows and scopes them to body", () => {
    const text = Array.from({ length: 100 }, (_, index) => String.fromCodePoint(0x4e00 + index)).join("");
    const expression = buildEvidenceMatchQuery(text);
    expect(expression?.split(" OR ")).toHaveLength(80);
    expect(expression).toMatch(/^body:/);
    expect(expression?.split(" OR ").slice(0, 3)).toEqual([`body:"${text.slice(0, 3)}"`, `body:"${text.slice(1, 4)}"`, `body:"${text.slice(2, 5)}"`]);
  });

  it("never raises an FTS syntax error for every evaluation question", async () => {
    const { default: cases } = await import("../../../eval/qa-cases.json");
    const database = sharedDatabase;
    if (database === undefined) throw new Error("expected the shared database");
    for (const item of cases) {
      const expression = buildEvidenceMatchQuery(item.question);
      if (expression !== null) expect(() => database.prepare(EVIDENCE_FTS_SQL).all(expression)).not.toThrow();
    }
  });
});

describe("migrations and EVIDENCE_FTS_SQL", () => {
  it("applies every migration in name order and indexes the supplementary article", () => {
    const database = migratedDatabase();
    expect((database.prepare("SELECT COUNT(*) AS count FROM evidence").get() as { count: number }).count).toBe(2837);
    expect((database.prepare("SELECT body FROM evidence WHERE id = ?").get("322AC0000000049-S136-1") as { body: string }).body).toBe(
      "使用者は、第三十九条第一項から第四項までの規定による有給休暇を取得した労働者に対して、賃金の減額その他不利益な取扱いをしないようにしなければならない。",
    );
    database.prepare("INSERT INTO ai_usage(day,neurons) VALUES (?, ?)").run("2026-12-20", 0);
    expect((database.prepare("SELECT anthropic_micro_usd FROM ai_usage").get() as { anthropic_micro_usd: number }).anthropic_micro_usd).toBe(0);
    const initialMatchQuery = buildEvidenceMatchQuery("有給休暇");
    if (initialMatchQuery === null) throw new Error("expected a match query");
    expect(
      (database.prepare(EVIDENCE_FTS_SQL).all(initialMatchQuery) as Array<{ body: string }>).some((row: { body: string }) => row.body.includes("有給休暇")),
    ).toBe(true);
    database
      .prepare("INSERT INTO evidence VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)")
      .run("later", "law", "労働基準法", "後", "url", "v", null, null, "now", "後から有給休暇を追加");
    const laterMatchQuery = buildEvidenceMatchQuery("有給休暇");
    if (laterMatchQuery === null) throw new Error("expected a match query");
    expect((database.prepare(EVIDENCE_FTS_SQL).all(laterMatchQuery) as Array<{ id: string }>).some((row: { id: string }) => row.id === "later")).toBe(true);
    database.close();
  });

  it("orders matching rows by relevance and returns no more than the search limit", () => {
    const database = migratedDatabase();
    for (let index = 1; index <= 45; index += 1)
      database
        .prepare(
          "INSERT INTO evidence(id,kind,title,locator,source_url,source_version,effective_from,effective_to,fetched_at,body) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        )
        .run(`relevance-${index}`, "law", "テスト", null, "url", "v1", null, null, "2026-12-20", `${"zzq ".repeat(index)}本文`);
    const matchQuery = buildEvidenceMatchQuery("zzq");
    if (matchQuery === null) throw new Error("expected a match query");
    const rows = database.prepare(EVIDENCE_FTS_SQL).all(matchQuery) as Array<{ id: string }>;
    expect(rows).toHaveLength(EVIDENCE_SEARCH_LIMIT);
    expect(rows.map((row) => row.id)).toEqual(Array.from({ length: 40 }, (_, index) => `relevance-${45 - index}`));
    database.close();
  });
});

describe("D1ConsultationRepository.search", () => {
  it("does not query when the match expression is null", async () => {
    const prepare = vi.fn();
    const repository = new D1ConsultationRepository({ prepare } as unknown as D1Database);
    await expect(repository.search("あいうえお")).resolves.toEqual([]);
    expect(prepare).not.toHaveBeenCalled();
  });

  it("treats punctuation-only and short-word questions as no evidence match", async () => {
    const prepare = vi.fn();
    const repository = new D1ConsultationRepository({ prepare } as unknown as D1Database);
    for (const input of ["。、!?", "a"]) {
      expect(buildEvidenceMatchQuery(input)).toBeNull();
      await expect(repository.search(input)).resolves.toEqual([]);
    }
    expect(prepare).not.toHaveBeenCalled();
  });
});
