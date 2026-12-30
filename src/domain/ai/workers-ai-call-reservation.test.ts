import { describe, expect, it } from "vitest";
import { convertTokensToNeurons } from "./ai-daily-budget";
import { promptInputTokenBound, reservedNeuronsForPrompt } from "./workers-ai-call-reservation";
import { CONSULTATION_MAX_OUTPUT_TOKENS, WORKERS_AI_CONSULTATION_MODEL } from "./workers-ai-consultation-model";

describe("promptInputTokenBound", () => {
  it.each([
    { name: "counts UTF-8 bytes of the system and user text plus the chat template overhead", prompt: { system: "a", user: "あ" }, expected: 1 + 3 + 512 },
    { name: "counts an empty prompt as the template overhead only", prompt: { system: "", user: "" }, expected: 512 },
  ])("$name", ({ prompt, expected }) => {
    expect(promptInputTokenBound(prompt)).toBe(expected);
  });
});

describe("reservedNeuronsForPrompt", () => {
  it("reserves the bounded input and the maximum output of the Gemma model", () => {
    const prompt = { system: "a".repeat(100), user: "b".repeat(100) };
    expect(reservedNeuronsForPrompt(prompt)).toBe(
      convertTokensToNeurons({
        model: WORKERS_AI_CONSULTATION_MODEL,
        inputTokens: promptInputTokenBound(prompt),
        outputTokens: CONSULTATION_MAX_OUTPUT_TOKENS,
      }),
    );
  });

  it("grows with the prompt size so a long consultation cannot pass with a short reservation", () => {
    const short = reservedNeuronsForPrompt({ system: "s", user: "u" });
    const long = reservedNeuronsForPrompt({ system: "s", user: "あ".repeat(20000) });
    expect(long).toBeGreaterThan(short);
  });
});
