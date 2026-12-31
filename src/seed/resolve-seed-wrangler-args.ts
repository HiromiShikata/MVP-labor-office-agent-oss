export function resolveSeedWranglerArgs(argv: string[]): string[] {
  if (argv.length === 0) return ["d1", "execute", "labor-office-agent-mvp", "--local", "--file=db/seed/demo-seed.sql"];
  if (argv.length === 1 && argv[0] === "--target=production") return ["d1", "execute", "labor-office-agent-mvp", "--remote", "--file=db/seed/demo-seed.sql"];
  throw new Error("Only --target=production is supported");
}
