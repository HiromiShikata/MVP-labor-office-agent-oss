import { describe, expect, it } from "vitest";
import { scoreRetrieval, summarizeRetrievalRecall } from "./retrieval-recall";

describe("scoreRetrieval", () => {
  it.each([
    {
      expectedArticles: ["労働基準法第20条", "通達"],
      retrieved: [
        { id: "e1", title: "労働基準法", locator: "第20条" },
        { id: "e2", title: "通達", locator: null },
      ],
      expected: { retrievedArticles: ["労働基準法第20条", "通達"], missingArticles: [] },
    },
    {
      expectedArticles: ["労働基準法 第20条"],
      retrieved: [{ id: "e1", title: "労働基準法", locator: "第20条" }],
      expected: { retrievedArticles: ["労働基準法 第20条"], missingArticles: [] },
    },
    {
      expectedArticles: ["労働基準法第32条"],
      retrieved: [{ id: "e1", title: "労働基準法", locator: "第20条" }],
      expected: { retrievedArticles: [], missingArticles: ["労働基準法第32条"] },
    },
  ])("scores expected articles", ({ expectedArticles, retrieved, expected }) => {
    expect(scoreRetrieval({ item: { id: "case", expectedArticles }, retrievedEvidence: retrieved })).toMatchObject({ id: "case", ...expected });
  });
});

describe("summarizeRetrievalRecall", () => {
  it("summarizes counts and treats empty expectations as fully retrieved", () => {
    expect(
      summarizeRetrievalRecall([
        { id: "a", retrievedArticles: ["x"], missingArticles: [] },
        { id: "b", retrievedArticles: [], missingArticles: ["y"] },
        { id: "c", retrievedArticles: [], missingArticles: [] },
      ]),
    ).toEqual({ expectedArticleCount: 2, retrievedArticleCount: 1, articleRecall: 0.5, casesWithExpectedArticles: 2, casesFullyRetrieved: 2 });
  });
});
