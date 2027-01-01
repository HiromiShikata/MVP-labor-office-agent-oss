import { describe, expect, it, vi } from "vitest";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import type { EvidenceForAnswer } from "../../domain/consultation/consultation-answer-generator";
import { ModelCallFailure, WorkersAiConsultationAnswerGenerator } from "./WorkersAiConsultationAnswerGenerator";

const input = { subject: "休暇", body: "日数は?", evidence: [{ id: "e1", title: "法令", locator: "1", body: "本文" }] satisfies EvidenceForAnswer[] };

// Shape of a chat completion returned by Workers AI for @cf/google/gemma-4-26b-a4b-it with thinking off.
function recordedGemmaChatCompletion(content: string | null, usage = { prompt_tokens: 42, completion_tokens: 46, neurons: 1.6363636255264282 }) {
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
        token_ids: null,
        routed_experts: null,
        weight_versions: null,
      },
    ],
    service_tier: null,
    usage: { ...usage, total_tokens: usage.prompt_tokens + usage.completion_tokens, prompt_tokens_details: { cached_tokens: 0 } },
  };
}

const answerJson = (body: string) => JSON.stringify({ body, topic: "休暇", confidence: 0.9, citedEvidenceIds: ["e1"] });

describe("WorkersAiConsultationAnswerGenerator", () => {
  it("sends the structured prompt and maps the response and usage", async () => {
    const run = vi.fn().mockResolvedValue({
      response: JSON.stringify({ body: "回答", topic: "休暇", confidence: 0.9, citedEvidenceIds: ["e1"] }),
      usage: { prompt_tokens: 120, completion_tokens: 40 },
    });
    const generator = new WorkersAiConsultationAnswerGenerator({ run });
    const answer = await generator.generate(input);
    expect(run).toHaveBeenCalledOnce();
    const [model, request] = run.mock.calls[0] as [string, { messages: unknown[]; max_tokens: number; response_format: unknown }];
    expect(model).toBe(WORKERS_AI_CONSULTATION_MODEL);
    expect(request.messages).toHaveLength(2);
    expect(request.messages[0]).toMatchObject({ role: "system" });
    expect(request.messages[1]).toMatchObject({ role: "user" });
    expect(request.max_tokens).toBe(CONSULTATION_MAX_OUTPUT_TOKENS);
    expect(request.response_format).toEqual({ type: "json_object" });
    expect(answer).toMatchObject({
      model: WORKERS_AI_CONSULTATION_MODEL,
      body: "回答",
      topic: "休暇",
      confidence: 0.9,
      citedEvidenceIds: ["e1"],
      inputTokens: 120,
      outputTokens: 40,
    });
  });

  it("reads the answer from a recorded Gemma 4 chat completion and keeps thinking off", async () => {
    const run = vi.fn().mockResolvedValue(recordedGemmaChatCompletion(answerJson("休憩なしの労働は健康被害の恐れがあります。")));
    const answer = await new WorkersAiConsultationAnswerGenerator({ run }).generate(input);
    const [, request] = run.mock.calls[0] as [string, Record<string, unknown>];
    expect(request).toMatchObject({ chat_template_kwargs: { enable_thinking: false } });
    expect(answer).toMatchObject({
      body: "休憩なしの労働は健康被害の恐れがあります。",
      topic: "休暇",
      confidence: 0.9,
      citedEvidenceIds: ["e1"],
      inputTokens: 42,
      outputTokens: 46,
    });
  });

  it.each([
    { name: "no generated text", content: null },
    { name: "an empty answer body", content: answerJson("") },
    { name: "a whitespace-only answer body", content: answerJson(" \n\t ") },
  ])("treats $name as a model failure that keeps the token counts", async ({ content }) => {
    const run = vi.fn().mockResolvedValue(recordedGemmaChatCompletion(content, { prompt_tokens: 42, completion_tokens: 1000, neurons: 30 }));
    const error = await new WorkersAiConsultationAnswerGenerator({ run })
      .generate(input)
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ModelCallFailure);
    expect(error).toMatchObject({ inputTokens: 42, outputTokens: 1000, modelResponded: true });
  });

  it("treats a response with neither choices nor response as a model failure without token counts", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({ run: vi.fn().mockResolvedValue({}) });
    await expect(generator.generate(input)).rejects.toThrow(ModelCallFailure);
    await expect(generator.generate(input)).rejects.toMatchObject({ inputTokens: undefined, outputTokens: undefined });
  });

  it("leaves token counts undefined when usage is absent", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({ run: vi.fn().mockResolvedValue({ response: answerJson("回答") }) });
    await expect(generator.generate(input)).resolves.toMatchObject({ body: "回答", inputTokens: undefined, outputTokens: undefined });
  });

  it("ignores token counts embedded in the JSON response when usage is absent", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({
      run: vi.fn().mockResolvedValue({ response: JSON.stringify({ body: "回答", inputTokens: 120, outputTokens: 40 }) }),
    });
    await expect(generator.generate(input)).resolves.toMatchObject({ inputTokens: undefined, outputTokens: undefined });
  });

  it("rejects invalid JSON as a model failure", async () => {
    const invalid = new WorkersAiConsultationAnswerGenerator({ run: vi.fn().mockResolvedValue({ response: "not json" }) });
    await expect(invalid.generate(input)).rejects.toThrow(ModelCallFailure);
  });
});

describe("WorkersAiConsultationAnswerGenerator parse failures", () => {
  it("carries the reported token counts out of a malformed response", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"body":"cut off', usage: { prompt_tokens: 300, completion_tokens: 1000 } });
    const error = await new WorkersAiConsultationAnswerGenerator({ run })
      .generate({ subject: "s", body: "b", evidence: [] })
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ModelCallFailure);
    expect(error).toMatchObject({ inputTokens: 300, outputTokens: 1000 });
    expect(error).toMatchObject({ modelResponded: true });
  });
});
