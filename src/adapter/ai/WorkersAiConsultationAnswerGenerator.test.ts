import { describe, expect, it, vi } from "vitest";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "../../domain/ai/workers-ai-consultation-model";
import type { EvidenceForAnswer } from "../../domain/consultation/consultation-answer-generator";
import { ModelCallFailure, WorkersAiConsultationAnswerGenerator } from "./WorkersAiConsultationAnswerGenerator";

const input = { subject: "休暇", body: "日数は?", evidence: [{ id: "e1", title: "法令", locator: "1", body: "本文" }] satisfies EvidenceForAnswer[] };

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

  it("leaves token counts undefined when usage is absent", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({ run: vi.fn().mockResolvedValue({ response: "{}" }) });
    await expect(generator.generate(input)).resolves.toMatchObject({ inputTokens: undefined, outputTokens: undefined });
  });

  it("ignores token counts embedded in the JSON response when usage is absent", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({
      run: vi.fn().mockResolvedValue({ response: JSON.stringify({ body: "回答", inputTokens: 120, outputTokens: 40 }) }),
    });
    await expect(generator.generate(input)).resolves.toMatchObject({ inputTokens: undefined, outputTokens: undefined });
  });

  it("uses an empty JSON object when response is absent and rejects invalid JSON", async () => {
    const generator = new WorkersAiConsultationAnswerGenerator({ run: vi.fn().mockResolvedValue({}) });
    await expect(generator.generate(input)).resolves.toMatchObject({ body: "", confidence: 0, citedEvidenceIds: [] });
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
