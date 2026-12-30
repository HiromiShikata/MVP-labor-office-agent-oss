import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildEvidenceDatabase, searchEvidence } from "./build-evidence-database";

describe("buildEvidenceDatabase", () => {
  it("applies the repository migrations and searches all evaluation questions", async () => {
    const database = await buildEvidenceDatabase(fileURLToPath(new URL("../../migrations", import.meta.url)));
    expect(database.prepare("SELECT COUNT(*) AS count FROM evidence").get().count).toBe(2837);
    const { default: cases } = await import("../../eval/qa-cases.json");
    for (const item of cases) expect(() => searchEvidence(database, item.question)).not.toThrow();
    expect(searchEvidence(database, "")).toEqual([]);
    database.close();
  }, 60000);

  it("adds proposed article evidence without duplicating text-search results", async () => {
    const database = await buildEvidenceDatabase(fileURLToPath(new URL("../../migrations", import.meta.url)));
    const textOnlyRows = searchEvidence(database, "海外出身スタッフの相談");
    expect(textOnlyRows.some((row) => row.title === "労働基準法" && row.locator === "第32条")).toBe(false);

    const rows = searchEvidence(database, "海外出身スタッフの相談", [{ lawTitle: "労働基準法", locator: "第32条" }]);
    expect(rows.some((row) => row.title === "労働基準法" && row.locator === "第32条")).toBe(true);
    expect(new Set(rows.map((row) => row.id)).size).toBe(rows.length);
    database.close();
  }, 60000);

  it.each(["当社の海外出身スタッフにも労働基準法は適用されますか。", "法定労働時間の上限は何時間ですか。"])(
    "keeps the existing no-proposal result stable for %s",
    async (text) => {
      const database = await buildEvidenceDatabase(fileURLToPath(new URL("../../migrations", import.meta.url)));
      const withoutProposals = searchEvidence(database, text);
      const withEmptyProposals = searchEvidence(database, text, []);
      const ids = withoutProposals.map((row) => row.id);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      expect(withEmptyProposals.map((row) => row.id)).toEqual(ids);
      database.close();
    },
    60000,
  );
});
