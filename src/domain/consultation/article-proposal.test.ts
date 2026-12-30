import { describe, expect, it } from "vitest";
import { buildArticleProposalPrompt, parseArticleProposalText } from "./article-proposal";

describe("parseArticleProposalText", () => {
  const cases = [
    {
      name: "parses a JSON article list",
      text: '{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}',
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    {
      name: "parses a JSON article list in a markdown fence",
      text: '```json\n{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}\n```',
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    {
      name: "parses a JSON article list followed by Japanese prose",
      text: '{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}\n\nこの提案を確認してください。',
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    {
      name: "parses a JSON article list preceded by prose",
      text: '関連する条文はこちらです。\n{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}',
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    {
      name: "parses a fenced JSON article list followed by prose",
      text: '```json\n{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}\n```\n補足説明です。',
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    {
      name: "drops entries with missing or invalid article fields",
      text: JSON.stringify({
        articles: [
          { lawTitle: "労働基準法", locator: "第32条" },
          { lawTitle: "", locator: "第1条" },
          { lawTitle: "労働基準法", locator: "" },
          { lawTitle: 32, locator: "第2条" },
          { lawTitle: "労働基準法", locator: 2 },
          { locator: "第3条" },
          { lawTitle: "労働基準法" },
        ],
      }),
      expected: [{ lawTitle: "労働基準法", locator: "第32条" }],
    },
    { name: "rejects non-JSON text", text: "not JSON", error: SyntaxError },
    { name: "rejects a JSON array", text: "[]", error: SyntaxError },
    { name: "rejects a JSON object without an articles array", text: "{}", error: SyntaxError },
    { name: "rejects an object with a non-array articles property", text: '{"articles":{}}', error: SyntaxError },
  ];

  it.each(cases)("$name", ({ text, expected, error }) => {
    if (error) {
      expect(() => parseArticleProposalText(text)).toThrow(error);
      return;
    }
    expect(parseArticleProposalText(text)).toEqual(expected);
  });
});

describe("buildArticleProposalPrompt", () => {
  it("returns a non-empty system prompt and the exact consultation input as JSON", () => {
    const input = { subject: "  法律の適用  ", body: "海外出身スタッフにも適用されますか？\n" };
    const prompt = buildArticleProposalPrompt(input);

    expect(prompt.system).toEqual(expect.any(String));
    expect(prompt.system.length).toBeGreaterThan(0);
    expect(JSON.parse(prompt.user)).toEqual(input);
  });
});
