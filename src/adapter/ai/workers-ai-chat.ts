export type WorkersAiChatPrompt = { system: string; user: string };

export type WorkersAiChatRequest = {
  messages: Array<{ role: "system" | "user"; content: string }>;
  max_tokens: number;
  response_format: { type: "json_object" };
  chat_template_kwargs?: { enable_thinking: false };
};

export type WorkersAiChatOutput = {
  text: string | undefined;
  inputTokens: number | undefined;
  outputTokens: number | undefined;
  neurons: number | undefined;
  servedModel: string | undefined;
};

type UnknownRecord = Record<string, unknown>;

function chatTemplateArgumentsForModel(model: string): { chat_template_kwargs?: { enable_thinking: false } } {
  return model.startsWith("@cf/google/gemma-4-") ? { chat_template_kwargs: { enable_thinking: false } } : {};
}

// Builds the single request every Workers AI caller sends. Gemma 4 runs with thinking off so the output budget holds the answer.
export function workersAiChatRequest(input: { model: string; prompt: WorkersAiChatPrompt; maxOutputTokens: number }): WorkersAiChatRequest {
  return {
    messages: [
      { role: "system", content: input.prompt.system },
      { role: "user", content: input.prompt.user },
    ],
    max_tokens: input.maxOutputTokens,
    response_format: { type: "json_object" },
    ...chatTemplateArgumentsForModel(input.model),
  };
}

function asRecord(value: unknown): UnknownRecord {
  return typeof value === "object" && value !== null ? (value as UnknownRecord) : {};
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" ? value : undefined;
}

// Reads the text from a chat completion (choices[0].message.content) or from the legacy response field.
function textOf(record: UnknownRecord): string | undefined {
  const firstChoice = Array.isArray(record.choices) ? asRecord(record.choices[0]) : {};
  const content = asRecord(firstChoice.message).content;
  if (typeof content === "string") return content;
  return typeof record.response === "string" ? record.response : undefined;
}

export function readWorkersAiChatOutput(result: unknown): WorkersAiChatOutput {
  const record = asRecord(result);
  const usage = asRecord(record.usage);
  return {
    text: textOf(record),
    inputTokens: numberOrUndefined(usage.prompt_tokens),
    outputTokens: numberOrUndefined(usage.completion_tokens),
    neurons: numberOrUndefined(usage.neurons),
    servedModel: typeof record.model === "string" ? record.model : undefined,
  };
}
