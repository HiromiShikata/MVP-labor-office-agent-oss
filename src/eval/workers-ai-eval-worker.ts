import { readWorkersAiChatOutput, workersAiChatRequest } from "../adapter/ai/workers-ai-chat";
import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../domain/ai/workers-ai-consultation-model";
import { neuronsForUsage, WORKERS_AI_RATES } from "../domain/ai/workers-ai-rates";

type AiBinding = { run(model: string, input: unknown): Promise<unknown> };
type WorkersAiRequestBody = { model: string; system: string; user: string };

function isWorkersAiRequestBody(value: unknown): value is WorkersAiRequestBody {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const body = value as Record<string, unknown>;
  return typeof body.model === "string" && typeof body.system === "string" && typeof body.user === "string";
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
  const output = readWorkersAiChatOutput(
    await ai.run(
      body.model,
      workersAiChatRequest({ model: body.model, prompt: { system: body.system, user: body.user }, maxOutputTokens: CONSULTATION_MAX_OUTPUT_TOKENS }),
    ),
  );
  if (output.text === undefined) return Response.json({ error: "Workers AI response has no generated text" }, { status: 502 });
  const inputTokens = output.inputTokens ?? 0;
  const outputTokens = output.outputTokens ?? 0;
  const neurons = output.neurons ?? neuronsForUsage({ model: body.model, inputTokens, outputTokens });
  return Response.json({ text: output.text, inputTokens, outputTokens, neurons, servedModel: output.servedModel ?? body.model });
}

const worker = {
  fetch(request: Request, env: { AI: AiBinding; EVAL_TOKEN: string }) {
    return handleWorkersAiEvalRequest(request, env.AI, env.EVAL_TOKEN);
  },
};

export default worker;
