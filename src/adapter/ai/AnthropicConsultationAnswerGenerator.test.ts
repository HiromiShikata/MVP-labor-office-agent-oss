import { describe, expect, it, vi } from "vitest";
import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../../domain/ai/workers-ai-consultation-model";
import { AnthropicConsultationAnswerGenerator } from "./AnthropicConsultationAnswerGenerator";

const input = { subject: "休暇", body: "日数は?", evidence: [] };

describe("AnthropicConsultationAnswerGenerator", () => {
  it("accepts the API-key/model constructor without a client", () => {
    expect(() => new AnthropicConsultationAnswerGenerator("key", "claude-haiku-5-5")).not.toThrow();
  });

  it("sends the prompt and maps answer usage", async () => {
    const create = vi.fn().mockResolvedValue({
      content: [{ type: "text", text: JSON.stringify({ body: "回答", topic: "賃金", confidence: 0.8, citedEvidenceIds: [] }) }],
      usage: { input_tokens: 300, output_tokens: 90 },
    });
    const generator = new AnthropicConsultationAnswerGenerator("key", "claude-haiku-5-5", { messages: { create } });
    const answer = await generator.generate(input);
    expect(create).toHaveBeenCalledOnce();
    const params = create.mock.calls[0][0] as { model: string; max_tokens: number; system: string; messages: unknown[] };
    expect(params.model).toBe("claude-haiku-5-5");
    expect(params.max_tokens).toBe(CONSULTATION_MAX_OUTPUT_TOKENS);
    expect(params.system).toEqual(expect.any(String));
    expect(params.messages).toEqual([{ role: "user", content: expect.any(String) }]);
    expect(answer).toMatchObject({ model: "claude-haiku-5-5", topic: "賃金", inputTokens: 300, outputTokens: 90 });
  });

  it("uses an empty JSON object when no text block exists", async () => {
    const generator = new AnthropicConsultationAnswerGenerator("key", "claude-haiku-5-5", {
      messages: { create: vi.fn().mockResolvedValue({ content: [{ type: "tool_use" }] }) },
    });
    await expect(generator.generate(input)).resolves.toMatchObject({ body: "", confidence: 0, citedEvidenceIds: [] });
  });
});
