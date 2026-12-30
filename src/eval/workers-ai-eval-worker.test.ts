import { describe, expect, it, vi } from "vitest";
import { neuronsForUsage } from "../domain/ai/workers-ai-rates";
import handleWorkersAiEvalRequest, { handleWorkersAiEvalRequest as namedHandleWorkersAiEvalRequest } from "./workers-ai-eval-worker";

type AiBinding = { run(model: string, input: unknown): Promise<unknown> };
const requestedModel = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
const requestBody = { model: requestedModel, system: "system instructions", user: "user question", maxOutputTokens: 1000 };
const token = "test-token";
const authorizedHeaders: Record<string, string> = { Authorization: `Bearer ${token}` };
const noAuthorizationHeaders: Record<string, string> = {};

const makeRequest = (body: unknown, path = "/generate", method = "POST", headers: Record<string, string> = authorizedHeaders) =>
  new Request(
    `https://example.test${path}`,
    method === "GET" || method === "HEAD"
      ? { method, headers: { "Content-Type": "application/json", ...headers } }
      : { method, body: JSON.stringify(body), headers: { "Content-Type": "application/json", ...headers } },
  );

const readJson = async (response: Response) => (await response.json()) as Record<string, unknown>;

describe("handleWorkersAiEvalRequest", () => {
  it.each([
    {
      name: "choices message content with served model",
      result: { choices: [{ message: { content: '{"a":1}' } }], usage: { prompt_tokens: 39, completion_tokens: 2, neurons: 1.5 }, model: "@cf/x-sd" },
      expected: { text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: "@cf/x-sd" },
    },
    {
      name: "response content with requested model",
      result: { response: '{"a":1}', usage: { prompt_tokens: 39, completion_tokens: 2, neurons: 1.5 } },
      expected: { text: '{"a":1}', inputTokens: 39, outputTokens: 2, neurons: 1.5, servedModel: requestedModel },
    },
  ])("maps $name to a binding response", async ({ result, expected }) => {
    const run = vi.fn().mockResolvedValue(result);
    const response = await namedHandleWorkersAiEvalRequest(makeRequest(requestBody), { run }, token);

    expect(response.status).toBe(200);
    expect(await readJson(response)).toEqual(expected);
    expect(run).toHaveBeenCalledOnce();
    expect(run).toHaveBeenCalledWith(requestedModel, {
      messages: [
        { role: "system", content: requestBody.system },
        { role: "user", content: requestBody.user },
      ],
      max_tokens: 1000,
      response_format: { type: "json_object" },
    });
  });

  it("turns off thinking for Gemma 4 so the 1,000-token answer budget is not spent on reasoning", async () => {
    const gemmaModel = "@cf/google/gemma-4-26b-a4b-it";
    const run = vi
      .fn()
      .mockResolvedValue({ choices: [{ message: { content: '{"a":1}', reasoning_content: null } }], usage: { prompt_tokens: 1, completion_tokens: 1 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest({ ...requestBody, model: gemmaModel }), { run }, token);

    expect(response.status).toBe(200);
    expect(run).toHaveBeenCalledWith(gemmaModel, {
      messages: [
        { role: "system", content: requestBody.system },
        { role: "user", content: requestBody.user },
      ],
      max_tokens: 1000,
      response_format: { type: "json_object" },
      chat_template_kwargs: { enable_thinking: false },
    });
  });

  it("sends the Llama request without a chat template argument", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 1, completion_tokens: 1 } });
    await namedHandleWorkersAiEvalRequest(makeRequest(requestBody), { run }, token);

    expect(run.mock.calls[0][1]).not.toHaveProperty("chat_template_kwargs");
  });

  it("calculates neurons from token usage when the response omits neurons", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 39, completion_tokens: 2 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest(requestBody), { run }, token);
    expect(await readJson(response)).toEqual({
      text: '{"a":1}',
      inputTokens: 39,
      outputTokens: 2,
      neurons: neuronsForUsage({ model: requestedModel, inputTokens: 39, outputTokens: 2 }),
      servedModel: requestedModel,
    });
  });

  it("returns 502 when AI returns no generated text", async () => {
    const run = vi.fn().mockResolvedValue({ usage: { prompt_tokens: 39, completion_tokens: 63, neurons: 1.2 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest(requestBody), { run }, token);

    expect(response.status).toBe(502);
    expect(await readJson(response)).toEqual(expect.objectContaining({ error: expect.any(String) }));
  });

  it.each([
    { name: "GET generate", path: "/generate", method: "GET", body: requestBody, status: 405 },
    { name: "POST other path", path: "/other", method: "POST", body: requestBody, status: 404 },
    { name: "invalid JSON", path: "/generate", method: "POST", body: undefined, status: 400 },
    { name: "missing model", path: "/generate", method: "POST", body: { system: "system", user: "user" }, status: 400 },
    { name: "non-string system", path: "/generate", method: "POST", body: { model: requestedModel, system: 1, user: "user" }, status: 400 },
    { name: "missing user", path: "/generate", method: "POST", body: { model: requestedModel, system: "system" }, status: 400 },
  ])("returns $status for $name", async ({ path, method, body, status }) => {
    const run = vi.fn();
    const request =
      body === undefined
        ? new Request(`https://example.test${path}`, { method, body: "not-json", headers: { "Content-Type": "application/json", ...authorizedHeaders } })
        : makeRequest(body, path, method);
    expect((await namedHandleWorkersAiEvalRequest(request, { run }, token)).status).toBe(status);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    { name: "unknown model", model: "unknown" },
    { name: "inherited Object.prototype key constructor", model: "constructor" },
    { name: "inherited Object.prototype key toString", model: "toString" },
    { name: "inherited Object.prototype key __proto__", model: "__proto__" },
  ])("returns 400 without calling AI for $name", async ({ model }) => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 1, completion_tokens: 1, neurons: 1 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest({ ...requestBody, model }), { run }, token);
    expect(response.status).toBe(400);
    expect(run).not.toHaveBeenCalled();
  });

  it.each([
    { name: "missing Authorization header", headers: noAuthorizationHeaders },
    { name: "wrong token", headers: { Authorization: "Bearer wrong-token" } },
    { name: "token without Bearer scheme", headers: { Authorization: token } },
    { name: "Basic scheme with the token", headers: { Authorization: `Basic ${token}` } },
    { name: "token that is a prefix of the expected token", headers: { Authorization: "Bearer test" } },
  ])("returns 401 without calling AI for $name", async ({ headers }) => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 1, completion_tokens: 1, neurons: 1 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest(requestBody, "/generate", "POST", headers), { run }, token);
    expect(response.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("returns 401 for every request when the expected token is the empty string", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 1, completion_tokens: 1, neurons: 1 } });
    const response = await namedHandleWorkersAiEvalRequest(makeRequest(requestBody, "/generate", "POST", { Authorization: "Bearer " }), { run }, "");
    expect(response.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });

  it("exports a fetch handler that rejects requests without the Authorization header", async () => {
    const run = vi.fn().mockResolvedValue({ response: '{"a":1}', usage: { prompt_tokens: 1, completion_tokens: 1, neurons: 1 } });
    const response = await handleWorkersAiEvalRequest.fetch(makeRequest(requestBody, "/generate", "POST", {}), { AI: { run } as AiBinding, EVAL_TOKEN: token });
    expect(response.status).toBe(401);
    expect(run).not.toHaveBeenCalled();
  });
});
