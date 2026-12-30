import { describe, expect, it, vi } from "vitest";
import { AnthropicArticleProposer, ArticleProposalFailure } from "./AnthropicArticleProposer";

describe("AnthropicArticleProposer", () => {
  it("sends the article proposal prompt and maps the response", async () => {
    const create = vi.fn().mockResolvedValue({
      content: [{ type: "text", text: '{"articles":[{"lawTitle":"労働基準法","locator":"第32条"}]}' }],
      usage: { input_tokens: 120, output_tokens: 30 },
    });
    const proposer = new AnthropicArticleProposer("api-key", "claude-test", { messages: { create } });
    await expect(proposer.propose({ subject: "s", body: "b" })).resolves.toEqual({
      articles: [{ lawTitle: "労働基準法", locator: "第32条" }],
      inputTokens: 120,
      outputTokens: 30,
    });
    expect(create).toHaveBeenCalledWith(
      expect.objectContaining({ model: "claude-test", max_tokens: 1024, system: expect.any(String), messages: expect.any(Array) }),
    );
    expect(create.mock.calls[0][0].system).not.toBe("");
  });

  it("throws when the text block is invalid", async () => {
    const proposer = new AnthropicArticleProposer("api-key", "claude-test", {
      messages: { create: vi.fn().mockResolvedValue({ content: [{ type: "text", text: "not json" }] }) },
    });
    await expect(proposer.propose({ subject: "s", body: "b" })).rejects.toThrow();
  });

  it("throws when the response has no text block", async () => {
    const proposer = new AnthropicArticleProposer("api-key", "claude-test", {
      messages: { create: vi.fn().mockResolvedValue({ content: [{ type: "image" }] }) },
    });
    await expect(proposer.propose({ subject: "s", body: "b" })).rejects.toThrow();
  });

  it("carries response usage when the proposal text is not parseable", async () => {
    const proposer = new AnthropicArticleProposer("api-key", "claude-test", {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{ type: "text", text: "not json" }],
          usage: { input_tokens: 1000, output_tokens: 50 },
        }),
      },
    });
    await expect(proposer.propose({ subject: "s", body: "b" })).rejects.toMatchObject({
      message: expect.any(String),
      inputTokens: 1000,
      outputTokens: 50,
    });
    await expect(proposer.propose({ subject: "s", body: "b" })).rejects.toBeInstanceOf(ArticleProposalFailure);
  });
});
