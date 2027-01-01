import { execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isTermsVersionKind, isUtcIso } from "../domain/terms/terms-version";

type RunCommand = (file: string, args: string[]) => string;
const runCommand: RunCommand = (file, args) => execFileSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });
const argument = (name: string, argv: string[]) => argv.find((value) => value.startsWith(`--${name}=`))?.slice(name.length + 3);
const quote = (value: string) => `'${value.replaceAll("'", "''")}'`;
export function registerTermsVersion(argv: string[], run: RunCommand = runCommand) {
  const kind = argument("kind", argv);
  const name = argument("name", argv);
  const effectiveAt = argument("effective-at", argv);
  const bodyFile = argument("body-file", argv);
  if (!isTermsVersionKind(kind) || !name || !effectiveAt || !bodyFile || !isUtcIso(effectiveAt))
    throw new Error("kind, name, effective-at (ISO UTC), and body-file are required");
  const body = readFileSync(bodyFile, "utf8");
  const toProduction = argv.includes("--target=production");
  const unfilledFields = body.match(/[[［][^\]\n］]*[\]］]/g) ?? [];
  if (toProduction && unfilledFields.length > 0)
    throw new Error(
      `the body still has an unfilled field in square brackets (${unfilledFields.join(", ")}); fill every field before registering it to production: ${bodyFile}`,
    );
  const target = toProduction ? "--remote" : "--local";
  const directory = mkdtempSync(join(tmpdir(), "terms-version-register-"));
  const sqlFile = join(directory, "register-terms-version.sql");
  try {
    writeFileSync(
      sqlFile,
      `INSERT INTO terms_versions(id,kind,name,effective_at,body) SELECT ${quote(randomUUID())},${quote(kind)},${quote(name)},${quote(effectiveAt)},${quote(body)} WHERE NOT EXISTS (SELECT 1 FROM terms_versions WHERE kind=${quote(kind)} AND name=${quote(name)});`,
    );
    const [result] = JSON.parse(run("npx", ["wrangler", "d1", "execute", "labor-office-agent-mvp", target, "--json", `--file=${sqlFile}`])) as {
      meta?: { changes?: unknown };
    }[];
    const changes = result?.meta?.changes;
    if (typeof changes !== "number") throw new Error("could not confirm the write: wrangler did not report how many terms versions were written");
    if (changes === 0) throw new Error(`terms version already exists: kind=${kind}, name=${name}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
