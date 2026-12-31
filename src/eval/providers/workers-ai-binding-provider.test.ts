import { describe, expect, it, vi } from "vitest";
import { createWorkersAiBindingProvider } from "./workers-ai-binding-provider";

const prompt = { system: "system instructions", user: "user question" };
const model = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

const response = (body: unknown, init?: ResponseInit) => new Response(JSON.stringify(body), init);

describe("createWorkersAiBindingProvider", () => {
  it("posts the prompt and maps the Workers AI response", async () => {
    const fetcher = vi.fn().mockResolvedValue(response({ text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: "@cf/x" }));
    const provider = createWorkersAiBindingProvider({ baseUrl: "https://example.test/ai", model, fetch: fetcher });

    await expect(provider.generate(prompt)).resolves.toEqual({ text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: "@cf/x" });
    expect(fetcher).toHaveBeenCalledOnce();
    const [url, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://example.test/ai/generate");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ "Content-Type": "application/json" });
    expect(JSON.parse(init.body as string)).toEqual({ model, system: prompt.system, user: prompt.user, maxOutputTokens: 1000 });
  });

  it.each([
    { name: "a token is given", token: "provider-token", expectedAuthorization: "Bearer provider-token" },
    { name: "no token is given", token: undefined, expectedAuthorization: undefined },
  ])("sends the Authorization header only when $name", async ({ token, expectedAuthorization }) => {
    const fetcher = vi.fn().mockResolvedValue(response({ text: '{"a":1}' }));
    const provider = createWorkersAiBindingProvider({ baseUrl: "https://example.test", model, token, fetch: fetcher });

    await provider.generate(prompt);
    const [, init] = fetcher.mock.calls[0] as [string, RequestInit];
    expect((init.headers as Record<string, string>).Authorization).toBe(expectedAuthorization);
  });

  it.each([
    { name: "non-OK response", body: { error: "failed" }, init: { status: 500 }, expectedError: /500/ },
    { name: "response missing text", body: { inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: model }, init: undefined, expectedError: /text/ },
  ])("rejects when $name", async ({ body, init, expectedError }) => {
    const fetcher = vi.fn().mockResolvedValue(response(body, init));
    const provider = createWorkersAiBindingProvider({ baseUrl: "https://example.test", model, fetch: fetcher });
    await expect(provider.generate(prompt)).rejects.toThrow(expectedError);
  });
});
