import { describe, expect, it } from "vitest";
import lawFixture from "./__fixtures__/322AC0000000049.json";
import { splitLawArticles } from "./split-law-articles";

describe("splitLawArticles", () => {
  const cases = [
    {
      name: "splits the Labor Standards Act into article paragraphs with provenance",
      lawFullText: lawFixture.law_full_text,
      context: {
        lawId: "322AC0000000049",
        lawTitle: "労働基準法",
        fetchedAt: "2026-12-19T00:00:00Z",
        sourceUrl: "https://laws.e-gov.go.jp/law/322AC0000000049",
      },
    },
  ];

  it.each(cases)("$name", ({ lawFullText, context }) => {
    const entries = splitLawArticles(lawFullText, context);
    const article36Paragraph1 = entries.find((entry) => entry.articleNumber === "36" && entry.paragraphNumber === "1");
    const article39Paragraph1 = entries.find((entry) => entry.articleNumber === "39" && entry.paragraphNumber === "1");

    expect(article36Paragraph1).toBeDefined();
    expect(article36Paragraph1?.body.startsWith("使用者は、当該事業場に")).toBe(true);
    expect(article36Paragraph1?.body).toContain("労働者の過半数で組織する労働組合");
    expect(article39Paragraph1).toBeDefined();
    expect(entries.every((entry) => entry.body.length > 0)).toBe(true);
    expect(
      entries.every(
        (entry) =>
          entry.lawId === context.lawId &&
          entry.lawTitle === context.lawTitle &&
          entry.sourceUrl === context.sourceUrl &&
          entry.fetchedAt === context.fetchedAt,
      ),
    ).toBe(true);
  });
});
