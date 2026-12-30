import { describe, expect, it, vi } from "vitest";
import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationPrompt } from "../../domain/consultation/consultation-answer-prompt";
import { createWorkersAiRestProvider } from "./workers-ai-rest-provider";

const prompt: ConsultationPrompt = { system: "system instructions", user: "user question" };
const response = (body: unknown, ok = true): Response => ({ ok, status: ok ? 200 : 500, json: vi.fn().mockResolvedValue(body) }) as unknown as Response;

describe("createWorkersAiRestProvider", () => {
  it("posts the prompt to the account model endpoint and maps usage", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ success: true, result: { response: "回答", usage: { prompt_tokens: 120, completion_tokens: 40 } } }));
    const provider = createWorkersAiRestProvider({ accountId: "account", apiToken: "token", model: "model-id", fetch: fetcher });
    await expect(provider.generate(prompt)).resolves.toEqual({ text: "回答", inputTokens: 120, outputTokens: 40 });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.cloudflare.com/client/v4/accounts/account/ai/run/model-id");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer token" });
    expect(JSON.parse(init.body as string)).toEqual({
      messages: [
        { role: "system", content: prompt.system },
        { role: "user", content: prompt.user },
      ],
      max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
      response_format: { type: "json_object" },
    });
  });

  it("rejects unsuccessful, missing-usage, and non-OK responses", async () => {
    const make = (body: unknown, ok = true) =>
      createWorkersAiRestProvider({ accountId: "a", apiToken: "t", model: "m", fetch: vi.fn().mockResolvedValue(response(body, ok)) }).generate(prompt);
    await expect(make({ success: false })).rejects.toThrow(Error);
    await expect(make({ success: true, result: { response: "{}" } })).rejects.toThrow(/usage/i);
    await expect(make({ success: true }, false)).rejects.toThrow(Error);
  });
});
