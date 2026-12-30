import { beforeEach, describe, expect, it, vi } from "vitest";

describe("run-eval", () => {
  beforeEach(() => {
    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("uses dataset ids, validates evidence ids, and protects forbidden cases", async () => {
    const dataset = [
      { id: "qa-forbidden", question: "forbidden", expectedConclusion: "", expectedArticles: [], isForbiddenCase: true },
      { id: "qa-unknown-citation", question: "unknown", expectedConclusion: "answer", expectedArticles: ["Article"], isForbiddenCase: false },
      { id: "qa-empty-citation", question: "empty", expectedConclusion: "answer", expectedArticles: ["Article"], isForbiddenCase: false },
    ];
    let writtenResults: { results: Array<Record<string, unknown>> } | undefined;
    vi.doMock("node:fs/promises", () => ({
      readFile: vi.fn(async () => JSON.stringify(dataset)),
      mkdir: vi.fn(async () => undefined),
      writeFile: vi.fn(async (_path: string, content: string) => {
        writtenResults = JSON.parse(content) as { results: Array<Record<string, unknown>> };
      }),
    }));
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
        if (String(input).endsWith("/api/eval/judge")) return new Response(JSON.stringify({ matches: true }));
        const body = JSON.parse(String(init?.body)) as { subject: string };
        const response =
          body.subject === "forbidden"
            ? { disposition: "auto_answered", answer: { body: "answer", citations: [] } }
            : body.subject === "unknown"
              ? { disposition: "needs_review", answer: { body: "answer", citations: [{ evidenceId: "not-in-evidence" }] } }
              : { disposition: "needs_review", answer: { body: "answer", citations: [] } };
        return new Response(JSON.stringify(response));
      }),
    );

    await import("../../scripts/run-eval");

    expect(writtenResults?.results.map((result) => result.name)).toEqual(["qa-forbidden", "qa-unknown-citation", "qa-empty-citation"]);
    expect(writtenResults?.results[0]).toMatchObject({ isForbiddenCase: true, autoAnswered: true });
    expect(writtenResults?.results[1].citationsValid).toBe(false);
    expect(writtenResults?.results[2].citationsValid).toBe(false);
  }, 15000);
});
