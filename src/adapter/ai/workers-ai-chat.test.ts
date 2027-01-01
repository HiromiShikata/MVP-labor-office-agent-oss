import { describe, expect, it, vi } from "vitest";
import { buildConsultationAnswerPrompt } from "../../domain/consultation/consultation-answer-prompt";
import { handleWorkersAiEvalRequest } from "../../eval/workers-ai-eval-worker";
import { WorkersAiConsultationAnswerGenerator } from "./WorkersAiConsultationAnswerGenerator";
import { readWorkersAiChatOutput, workersAiChatRequest } from "./workers-ai-chat";

const gemmaModel = "@cf/google/gemma-4-26b-a4b-it";
const llamaModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const prompt = { system: "system instructions", user: "user question" };

describe("workersAiChatRequest", () => {
  it.each([
    { name: "a Gemma 4 model turns thinking off", model: gemmaModel, extra: { chat_template_kwargs: { enable_thinking: false } } },
    { name: "a Llama model sends no chat template argument", model: llamaModel, extra: {} },
  ])("builds the request for $name", ({ model, extra }) => {
    expect(workersAiChatRequest({ model, prompt, maxOutputTokens: 1000 })).toEqual({
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      max_tokens: 1000,
      response_format: { type: "json_object" },
      ...extra,
    });
  });
});

describe("readWorkersAiChatOutput", () => {
  it.each([
    {
      name: "a chat completion",
      result: { choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 39, completion_tokens: 2, neurons: 1.5 }, model: "@cf/x" },
      expected: { text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: "@cf/x" },
    },
    {
      name: "a legacy response field",
      result: { response: '{"a":1}', usage: { prompt_tokens: 39, completion_tokens: 2 } },
      expected: { text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: undefined, servedModel: undefined },
    },
    {
      name: "a chat completion whose content is null",
      result: { choices: [{ message: { content: null, reasoning: "plan" } }], usage: { prompt_tokens: 39, completion_tokens: 1000 } },
      expected: { text: undefined, inputTokens: 39, outputTokens: 1000, neurons: undefined, servedModel: undefined },
    },
    {
      name: "a result with usage but no text field",
      result: { usage: { prompt_tokens: 1, completion_tokens: 2 } },
      expected: { text: undefined, inputTokens: 1, outputTokens: 2, neurons: undefined, servedModel: undefined },
    },
    {
      name: "a non-object result",
      result: "text",
      expected: { text: undefined, inputTokens: undefined, outputTokens: undefined, neurons: undefined, servedModel: undefined },
    },
  ])("reads $name", ({ result, expected }) => {
    expect(readWorkersAiChatOutput(result)).toEqual(expected);
  });
});

describe("product and evaluation worker requests", () => {
  it("send the same Workers AI request for the same Gemma 4 consultation prompt", async () => {
    const answerPrompt = buildConsultationAnswerPrompt({ subject: "休暇", body: "日数は?", evidence: [] });
    const productRun = vi.fn().mockResolvedValue({ choices: [{ message: { content: '{"body":"回答"}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    await new WorkersAiConsultationAnswerGenerator({ run: productRun }).generate({ subject: "休暇", body: "日数は?", evidence: [] });

    const evalRun = vi.fn().mockResolvedValue({ choices: [{ message: { content: '{"body":"回答"}' } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    await handleWorkersAiEvalRequest(
      new Request("https://example.test/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: "Bearer test-token" },
        body: JSON.stringify({ model: gemmaModel, system: answerPrompt.system, user: answerPrompt.user, maxOutputTokens: 1000 }),
      }),
      { run: evalRun },
      "test-token",
    );

    expect(productRun).toHaveBeenCalledOnce();
    expect(evalRun).toHaveBeenCalledOnce();
    expect(productRun.mock.calls[0]).toEqual(evalRun.mock.calls[0]);
  });
});
