import { describe, expect, it } from "vitest";
import { CONSULTATION_ANTHROPIC_MODEL } from "./consultation-answer-model";

describe("CONSULTATION_ANTHROPIC_MODEL", () => {
  it("is the Claude Haiku 5.5 model used when the consultation generator is Anthropic and no model is configured", () => {
    expect(CONSULTATION_ANTHROPIC_MODEL).toBe("claude-haiku-5-5");
  });
});
