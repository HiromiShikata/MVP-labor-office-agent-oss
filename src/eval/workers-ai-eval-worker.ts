import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../domain/ai/workers-ai-consultation-model";
import { neuronsForUsage, WORKERS_AI_RATES } from "../domain/ai/workers-ai-rates";

type AiBinding = { run(model: string, input: unknown): Promise<unknown> };
type WorkersAiRequestBody = { model: string; system: string; user: string };

function isWorkersAiRequestBody(value: unknown): value is WorkersAiRequestBody {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  return typeof body.model === "string" && typeof body.system === "string" && typeof body.user === "string";
}

function chatTemplateArgumentsForModel(model: string): { chat_template_kwargs?: { enable_thinking: false } } {
  return model.startsWith("@cf/google/gemma-4-") ? { chat_template_kwargs: { enable_thinking: false } } : {};
}

export async function handleWorkersAiEvalRequest(request: Request, ai: AiBinding, expectedToken: string): Promise<Response> {
  const url = new URL(request.url);
  if (url.pathname !== "/generate") return new Response("Not found", { status: 404 });
  if (typeof expectedToken !== "string" || expectedToken.length === 0) return new Response("Unauthorized", { status: 401 });
  if (request.headers.get("Authorization") !== `Bearer ${expectedToken}`) return new Response("Unauthorized", { status: 401 });
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return new Response("Invalid JSON", { status: 400 });
  }
  if (!isWorkersAiRequestBody(body) || !Object.hasOwn(WORKERS_AI_RATES, body.model)) return new Response("Invalid request", { status: 400 });
  const result = (await ai.run(body.model, {
    messages: [
      { role: "system", content: body.system },
      { role: "user", content: body.user },
    ],
    max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
    response_format: { type: "json_object" },
    ...chatTemplateArgumentsForModel(body.model),
  })) as {
    response?: unknown;
    choices?: Array<{ message?: { content?: unknown } }>;
    usage?: { prompt_tokens?: unknown; completion_tokens?: unknown; neurons?: unknown };
    model?: unknown;
  };
  const text = typeof result.response === "string" ? result.response : result.choices?.[0]?.message?.content;
  if (typeof text !== "string") return Response.json({ error: "Workers AI response has no generated text" }, { status: 502 });
  const inputTokens = typeof result.usage?.prompt_tokens === "number" ? result.usage.prompt_tokens : 0;
  const outputTokens = typeof result.usage?.completion_tokens === "number" ? result.usage.completion_tokens : 0;
  const neurons = typeof result.usage?.neurons === "number" ? result.usage.neurons : neuronsForUsage({ model: body.model, inputTokens, outputTokens });
  return Response.json({ text, inputTokens, outputTokens, neurons, servedModel: typeof result.model === "string" ? result.model : body.model });
}

const worker = {
  fetch(request: Request, env: { AI: AiBinding; EVAL_TOKEN: string }) {
    return handleWorkersAiEvalRequest(request, env.AI, env.EVAL_TOKEN);
  },
};

export default worker;
