import { chmod, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import type { ConsultationPrompt } from "../../domain/consultation/consultation-answer-prompt";
import { createClaudeCliProvider } from "./claude-cli-provider";

const prompt: ConsultationPrompt = { system: "system instructions", user: "user question" };

describe("createClaudeCliProvider", () => {
  it("invokes Claude CLI with the required isolated JSON options and maps usage", async () => {
    const largePrompt: ConsultationPrompt = { system: prompt.system, user: "u".repeat(300000) };
    const exec = vi.fn(async (_args: string[], _options: { cwd: string }, _input?: string) =>
      JSON.stringify({
        is_error: false,
        result: "回答",
        usage: { input_tokens: 100, cache_creation_input_tokens: 20, cache_read_input_tokens: 30, output_tokens: 40 },
      }),
    );
    const provider = createClaudeCliProvider({ model: "claude-opus-5-5", workingDirectory: "/tmp/empty", exec });
    await expect(provider.generate(largePrompt)).resolves.toEqual({ text: "回答", inputTokens: 150, outputTokens: 40 });
    expect(exec).toHaveBeenCalledOnce();
    const args = exec.mock.calls[0][0] as string[];
    expect(exec.mock.calls[0][1]).toEqual({ cwd: "/tmp/empty" });
    for (const argument of [
      "-p",
      "--model",
      "claude-opus-5-5",
      "--output-format",
      "json",
      "--system-prompt",
      largePrompt.system,
      "--tools",
      "",
      "--strict-mcp-config",
      "--no-session-persistence",
      "--disable-slash-commands",
      "--setting-sources",
      "project",
    ])
      expect(args).toContain(argument);
    expect(args.every((argument) => !argument.includes(largePrompt.user))).toBe(true);
    expect(exec.mock.calls[0][2]).toBe(largePrompt.user);
  });

  it("rejects an error result with the result text", async () => {
    const provider = createClaudeCliProvider({
      model: "claude-opus-5-5",
      workingDirectory: "/tmp/empty",
      exec: vi.fn().mockResolvedValue(JSON.stringify({ is_error: true, result: "CLI failed" })),
    });
    await expect(provider.generate(prompt)).rejects.toThrow("CLI failed");
  });

  it("closes stdin for the default Claude CLI execution", async () => {
    const workingDirectory = await mkdtemp(join(tmpdir(), "claude-cli-provider-"));
    const originalPath = process.env.PATH;
    const largeUserPrompt = "u".repeat(300000);
    try {
      await writeFile(join(workingDirectory, "claude"), '#!/bin/sh\nbytes=$(cat | wc -c)\nprintf \'{"is_error":false,"result":"%s"}\\n\' "$bytes"\n');
      await chmod(join(workingDirectory, "claude"), 0o755);
      process.env.PATH = `${workingDirectory}:${originalPath ?? ""}`;
      const provider = createClaudeCliProvider({ model: "claude-opus-5-5", workingDirectory });
      await expect(provider.generate({ system: prompt.system, user: largeUserPrompt })).resolves.toEqual({ text: "300000" });
    } finally {
      if (originalPath === undefined) delete process.env.PATH;
      else process.env.PATH = originalPath;
      await rm(workingDirectory, { recursive: true, force: true });
    }
  }, 2000);
});
