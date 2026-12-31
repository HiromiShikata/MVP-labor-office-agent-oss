import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationPrompt } from "../../domain/consultation/consultation-answer-prompt";

export function createWorkersAiBindingProvider(input: { baseUrl: string; model: string; token?: string; fetch?: typeof fetch }) {
  const fetcher = input.fetch ?? fetch;
  return {
    async generate(prompt: ConsultationPrompt) {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (input.token) headers.Authorization = `Bearer ${input.token}`;
      const response = await fetcher(`${input.baseUrl}/generate`, {
        method: "POST",
        headers,
        body: JSON.stringify({ model: input.model, system: prompt.system, user: prompt.user, maxOutputTokens: CONSULTATION_MAX_OUTPUT_TOKENS }),
      });
      if (!response.ok) throw new Error(`Workers AI binding request failed: ${response.status}`);
      const data = (await response.json()) as { text?: unknown; inputTokens?: unknown; outputTokens?: unknown; neurons?: unknown; servedModel?: unknown };
      if (typeof data.text !== "string") throw new Error("Workers AI binding response is missing text");
      return {
        text: data.text,
        inputTokens: typeof data.inputTokens === "number" ? data.inputTokens : undefined,
        outputTokens: typeof data.outputTokens === "number" ? data.outputTokens : undefined,
        neurons: typeof data.neurons === "number" ? data.neurons : 0,
        servedModel: typeof data.servedModel === "string" ? data.servedModel : input.model,
      };
    },
  };
}
