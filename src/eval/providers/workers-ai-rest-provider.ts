import { CONSULTATION_MAX_OUTPUT_TOKENS } from "../../domain/ai/workers-ai-consultation-model";
import type { ConsultationPrompt } from "../../domain/consultation/consultation-answer-prompt";
import type { ModelProviderResult } from "./claude-cli-provider";
export function createWorkersAiRestProvider(input: { accountId: string; apiToken: string; model: string; fetch?: typeof fetch }) {
  const fetcher = input.fetch ?? fetch;
  return {
    async generate(prompt: ConsultationPrompt): Promise<ModelProviderResult> {
      const response = await fetcher(`https://api.cloudflare.com/client/v4/accounts/${input.accountId}/ai/run/${input.model}`, {
        method: "POST",
        headers: { Authorization: `Bearer ${input.apiToken}`, "content-type": "application/json" },
        body: JSON.stringify({
          messages: [
            { role: "system", content: prompt.system },
            { role: "user", content: prompt.user },
          ],
          max_tokens: CONSULTATION_MAX_OUTPUT_TOKENS,
          response_format: { type: "json_object" },
        }),
      });
      if (!response.ok) throw new Error(`Workers AI request failed: ${response.status}`);
      const data = (await response.json()) as {
        success?: boolean;
        result?: { response?: string; usage?: { prompt_tokens?: number; completion_tokens?: number } };
      };
      if (!data.success || !data.result?.usage) throw new Error("Workers AI response is missing usage");
      return { text: data.result.response ?? "{}", inputTokens: data.result.usage.prompt_tokens, outputTokens: data.result.usage.completion_tokens };
    },
  };
}
