import { convertTokensToNeurons } from "./ai-daily-budget";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "./workers-ai-consultation-model";

const CHAT_TEMPLATE_OVERHEAD_BYTES = 512;

export function promptInputTokenBound(prompt: { system: string; user: string }): number {
  return new TextEncoder().encode(prompt.system + prompt.user).length + CHAT_TEMPLATE_OVERHEAD_BYTES;
}

export function reservedNeuronsForPrompt(prompt: { system: string; user: string }): number {
  return convertTokensToNeurons({
    model: WORKERS_AI_CONSULTATION_MODEL,
    inputTokens: promptInputTokenBound(prompt),
    outputTokens: CONSULTATION_MAX_OUTPUT_TOKENS,
  });
}
