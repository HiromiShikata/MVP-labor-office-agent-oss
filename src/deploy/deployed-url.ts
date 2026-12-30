export function extractWorkersDevUrl(wranglerOutput: string): string | null {
  return wranglerOutput.match(/https:\/\/[^\s]+\.workers\.dev/)?.[0] ?? null;
}

export function resolveHealthUrl(input: { customRoute: string | null; workersDevUrl: string | null }): string {
  if (input.customRoute !== null) return `https://${input.customRoute}/health`;
  if (input.workersDevUrl !== null) return `${input.workersDevUrl}/health`;
  throw new Error("No deployed health URL source is set");
}
