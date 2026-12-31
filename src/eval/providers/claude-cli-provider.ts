import { execFile as execFileCallback } from "node:child_process";
import { promisify } from "node:util";
import type { ConsultationPrompt } from "../../domain/consultation/consultation-answer-prompt";

const execFile = promisify(execFileCallback);
export type ModelProviderResult = { text: string; inputTokens?: number; outputTokens?: number };
export function createClaudeCliProvider(input: {
  model: string;
  workingDirectory: string;
  exec?: (args: string[], options: { cwd: string }, input: string) => Promise<string>;
}) {
  const execute =
    input.exec ??
    (async (args: string[], options: { cwd: string }, userPrompt: string) => {
      const execution = execFile("claude", args, { cwd: options.cwd });
      execution.child.stdin?.end(userPrompt);
      return (await execution).stdout;
    });
  return {
    async generate(prompt: ConsultationPrompt): Promise<ModelProviderResult> {
      const args = [
        "-p",
        "--model",
        input.model,
        "--output-format",
        "json",
        "--system-prompt",
        prompt.system,
        "--tools",
        "",
        "--strict-mcp-config",
        "--mcp-config",
        JSON.stringify({ mcpServers: {} }),
        "--no-session-persistence",
        "--disable-slash-commands",
        "--setting-sources",
        "project",
      ];
      const parsed = JSON.parse(await execute(args, { cwd: input.workingDirectory }, prompt.user)) as {
        is_error?: boolean;
        result?: string;
        usage?: { input_tokens?: number; cache_creation_input_tokens?: number; cache_read_input_tokens?: number; output_tokens?: number };
      };
      if (parsed.is_error) throw new Error(parsed.result ?? "Claude CLI failed");
      const usage = parsed.usage;
      return {
        text: parsed.result ?? "",
        inputTokens: usage ? (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0) : undefined,
        outputTokens: usage?.output_tokens,
      };
    },
  };
}
