import { describe, expect, it, vi } from "vitest";
import { convertTokensToNeurons } from "../../domain/ai/ai-daily-budget";
import { promptInputTokenBound, reservedNeuronsForPrompt } from "../../domain/ai/workers-ai-call-reservation";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import { buildArticleProposalPrompt, type ProposedArticle } from "../../domain/consultation/article-proposal";
import { ArticleProposalFailure } from "./AnthropicArticleProposer";
import { type WorkersAiArticleGenerator, WorkersAiArticleProposer, WorkersAiBindingArticleGenerator } from "./WorkersAiArticleProposer";

const input = { subject: "休日労働", body: "休日に勤務した場合の割増賃金を確認したい。" };
const prompt = buildArticleProposalPrompt(input);
const articles: ProposedArticle[] = [{ lawTitle: "労働基準法", locator: "第37条" }];

function createGenerator(result: { text: string; inputTokens: number; outputTokens: number; neurons: number }) {
  return vi.fn<WorkersAiArticleGenerator["generate"]>().mockResolvedValue(result);
}

describe("WorkersAiArticleProposer", () => {
  it("sends the built article proposal prompt and maps the response", async () => {
    const generate = createGenerator({
      text: JSON.stringify({ articles }),
      inputTokens: 120,
      outputTokens: 30,
      neurons: 42,
    });
    const proposer = new WorkersAiArticleProposer({ generate });

    await expect(proposer.propose(input)).resolves.toEqual({
      articles,
      inputTokens: 120,
      outputTokens: 30,
      neurons: 42,
    });
    expect(generate).toHaveBeenCalledTimes(1);
    expect(generate).toHaveBeenCalledWith(prompt);
  });

  it.each([
    ["accepts a JSON code fence", '```json\n{"articles":[{"lawTitle":"労働基準法","locator":"第37条"}]}\n```', articles],
    ["accepts an empty articles array", '{"articles":[]}', []],
  ])("%s", async (_caseName, text, expectedArticles) => {
    const generate = createGenerator({ text, inputTokens: 80, outputTokens: 12, neurons: 9 });
    const proposer = new WorkersAiArticleProposer({ generate });

    await expect(proposer.propose(input)).resolves.toEqual({
      articles: expectedArticles,
      inputTokens: 80,
      outputTokens: 12,
      neurons: 9,
    });
  });

  it.each([
    ["has no JSON object", "not json"],
    ["has an array as its top-level value", '[{"lawTitle":"労働基準法","locator":"第37条"}]'],
    ["has no articles array", "{}"],
    ["has a row with an empty law title", '{"articles":[{"lawTitle":"","locator":"第37条"}]}'],
    ["has a row with an empty locator", '{"articles":[{"lawTitle":"労働基準法","locator":""}]}'],
  ])("throws ArticleProposalFailure when the response %s", async (_caseName, text) => {
    const generate = createGenerator({ text, inputTokens: 1000, outputTokens: 50, neurons: 77 });
    const proposer = new WorkersAiArticleProposer({ generate });
    const result = proposer.propose(input);

    await expect(result).rejects.toBeInstanceOf(ArticleProposalFailure);
    await expect(result).rejects.toMatchObject({ inputTokens: 1000, outputTokens: 50 });
  });

  it("propagates a generator error unchanged", async () => {
    const generatorError = new Error("Workers AI unavailable");
    const generate = vi.fn<WorkersAiArticleGenerator["generate"]>().mockRejectedValue(generatorError);
    const proposer = new WorkersAiArticleProposer({ generate });

    await expect(proposer.propose(input)).rejects.toBe(generatorError);
  });
});

describe("WorkersAiBindingArticleGenerator", () => {
  it("runs the Gemma model with the article prompt and reports usage in Neurons", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"articles":[]}', usage: { prompt_tokens: 100, completion_tokens: 20 } });
    const result = await new WorkersAiBindingArticleGenerator({ run }).generate(prompt);
    expect(run).toHaveBeenCalledWith(
      WORKERS_AI_CONSULTATION_MODEL,
      expect.objectContaining({
        messages: [
          { role: "system", content: prompt.system },
          { role: "user", content: prompt.user },
        ],
        max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
      }),
    );
    expect(result).toEqual({
      text: '{"articles":[]}',
      inputTokens: 100,
      outputTokens: 20,
      neurons: convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 100, outputTokens: 20 }),
    });
  });

  it.each([
    { name: "a short prompt", body: input.body },
    { name: "a prompt above the 8000-token bound", body: "労働時間の上限を確認したい。".repeat(1500) },
  ])("reports the full reservation when the response has no usage object for $name", async ({ body }) => {
    const longPrompt = buildArticleProposalPrompt({ subject: input.subject, body });
    const run = vi.fn().mockResolvedValue({ response: '{"articles":[]}' });
    const result = await new WorkersAiBindingArticleGenerator({ run }).generate(longPrompt);
    expect(result.inputTokens).toBe(promptInputTokenBound(longPrompt));
    expect(result.outputTokens).toBe(CONSULTATION_MAX_OUTPUT_TOKENS);
    expect(result.neurons).toBe(reservedNeuronsForPrompt(longPrompt));
  });

  it("propagates a binding error so no usage is reported for it", async () => {
    const run = vi.fn().mockRejectedValue(new Error("binding down"));
    await expect(new WorkersAiBindingArticleGenerator({ run }).generate(prompt)).rejects.toThrow("binding down");
  });
});

// Shape of a chat completion returned by Workers AI for @cf/google/gemma-4-26b-a4b-it with thinking off.
function recordedGemmaChatCompletion(content: string | null, usage: { prompt_tokens: number; completion_tokens: number }) {
  return {
    id: "chatcmpl-recorded",
    object: "chat.completion",
    created: 1798784363,
    model: "@cf/google/gemma-4-26b-a4b-it",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content, refusal: null, audio: null, function_call: null, reasoning: null },
        logprobs: null,
        finish_reason: "stop",
        stop_reason: 106,
      },
    ],
    usage: { ...usage, total_tokens: usage.prompt_tokens + usage.completion_tokens, neurons: 1.6363636255264282 },
  };
}

describe("WorkersAiArticleProposer with a Workers AI chat completion", () => {
  it("resolves the articles from the chat completion text and keeps thinking off", async () => {
    const run = vi
      .fn()
      .mockResolvedValue(
        recordedGemmaChatCompletion('{"articles":[{"lawTitle":"労働基準法","locator":"第37条"}]}', { prompt_tokens: 42, completion_tokens: 46 }),
      );
    const proposal = await new WorkersAiArticleProposer(new WorkersAiBindingArticleGenerator({ run })).propose(input);
    expect(proposal).toEqual({
      articles,
      inputTokens: 42,
      outputTokens: 46,
      neurons: convertTokensToNeurons({ model: WORKERS_AI_CONSULTATION_MODEL, inputTokens: 42, outputTokens: 46 }),
    });
    expect(run.mock.calls[0][1]).toMatchObject({ chat_template_kwargs: { enable_thinking: false }, response_format: { type: "json_object" } });
  });

  it("keeps the token counts of a chat completion without text so the failed call is still counted", async () => {
    const run = vi.fn().mockResolvedValue(recordedGemmaChatCompletion(null, { prompt_tokens: 100, completion_tokens: 1000 }));
    const result = new WorkersAiArticleProposer(new WorkersAiBindingArticleGenerator({ run })).propose(input);
    await expect(result).rejects.toBeInstanceOf(ArticleProposalFailure);
    await expect(result).rejects.toMatchObject({ inputTokens: 100, outputTokens: 1000 });
  });
});
