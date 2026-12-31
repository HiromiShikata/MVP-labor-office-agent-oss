import { execFileSync } from "node:child_process";
import { resolveSeedWranglerArgs } from "../src/seed/resolve-seed-wrangler-args";

execFileSync("npx", ["wrangler", ...resolveSeedWranglerArgs(process.argv.slice(2))], { stdio: "inherit" });
