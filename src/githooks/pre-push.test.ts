import { spawnSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const hookPath = fileURLToPath(new URL("../../.githooks/pre-push", import.meta.url));
const ZERO_SHA = "0000000000000000000000000000000000000000";
const SOME_SHA = "1111111111111111111111111111111111111111";
const BASE_FILES = ["src/a.ts", "src/b.tsx", "migrations/0001.sql", "package.json"];
const COMMITTER = "committer test <test@example.com> 0 +0000";

type Scenario = {
  name: string;
  changedFiles: string[];
  createOriginMain: boolean;
  deleteOnly: boolean;
  failPattern: string;
  expectedExitNonZero: boolean;
  expectedLog: string[];
};

const scenarios: Scenario[] = [
  {
    name: "runs related tests only for changed TypeScript files, not the full suite",
    changedFiles: ["src/a.ts", "migrations/0001.sql"],
    createOriginMain: true,
    deleteOnly: false,
    failPattern: "",
    expectedExitNonZero: false,
    expectedLog: ["npm run lint", "npm run typecheck", "npx vitest related --run src/a.ts"],
  },
  {
    name: "runs related tests for every changed TypeScript file in one call",
    changedFiles: ["src/a.ts", "src/b.tsx"],
    createOriginMain: true,
    deleteOnly: false,
    failPattern: "",
    expectedExitNonZero: false,
    expectedLog: ["npm run lint", "npm run typecheck", "npx vitest related --run src/a.ts src/b.tsx"],
  },
  {
    name: "runs no tests when only non-TypeScript files change",
    changedFiles: ["migrations/0001.sql", "package.json"],
    createOriginMain: true,
    deleteOnly: false,
    failPattern: "",
    expectedExitNonZero: false,
    expectedLog: ["npm run lint", "npm run typecheck"],
  },
  {
    name: "exits 0 without running any check when the push only deletes a branch",
    changedFiles: ["src/a.ts"],
    createOriginMain: true,
    deleteOnly: true,
    failPattern: "",
    expectedExitNonZero: false,
    expectedLog: [],
  },
  {
    name: "stops before testing when lint fails",
    changedFiles: ["src/a.ts"],
    createOriginMain: true,
    deleteOnly: false,
    failPattern: "npm run lint",
    expectedExitNonZero: true,
    expectedLog: ["npm run lint"],
  },
  {
    name: "exits non-zero when a related test fails",
    changedFiles: ["src/a.ts"],
    createOriginMain: true,
    deleteOnly: false,
    failPattern: "npx vitest related",
    expectedExitNonZero: true,
    expectedLog: ["npm run lint", "npm run typecheck", "npx vitest related --run src/a.ts"],
  },
  {
    name: "stops with an error and runs no tests when origin/main is missing",
    changedFiles: ["src/a.ts"],
    createOriginMain: false,
    deleteOnly: false,
    failPattern: "",
    expectedExitNonZero: true,
    expectedLog: ["npm run lint", "npm run typecheck"],
  },
];

const fakeToolScript = (toolName: string): string =>
  [
    "#!/bin/sh",
    `printf '%s\\n' "${toolName} $*" >> "$FAKE_LOG"`,
    'if [ -n "$FAKE_FAIL_PATTERN" ]; then',
    `  case "${toolName} $*" in`,
    '    *"$FAKE_FAIL_PATTERN"*) exit 1 ;;',
    "  esac",
    "fi",
    "exit 0",
    "",
  ].join("\n");

let root = "";
let repo = "";
let bin = "";
let logPath = "";
let baseSha = "";

const gitEnv = (): NodeJS.ProcessEnv => Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith("GIT_")));

const git = (args: string[]): string => {
  const result = spawnSync("git", ["-c", "user.name=test", "-c", "user.email=test@example.com", ...args], { cwd: repo, encoding: "utf8", env: gitEnv() });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(" ")} failed: ${result.stderr}`);
  }
  return result.stdout.trim();
};

const blob = (content: string): string => `data ${Buffer.byteLength(content)}\n${content}\n`;

const fileOps = (files: string[], version: "base" | "changed"): string =>
  files.map((file) => `M 100644 inline ${file}\n${blob(`// ${file} ${version}\n`)}`).join("");

const buildFastImportStream = (): string => {
  const base = `commit refs/remotes/origin/main\nmark :1\n${COMMITTER}\n${blob("base")}${fileOps(BASE_FILES, "base")}\n`;
  const scenarioCommits = scenarios.map(
    (scenario, index) =>
      `commit refs/heads/scenario-${index}\nmark :${index + 2}\n${COMMITTER}\n${blob("change")}from :1\n${fileOps(scenario.changedFiles, "changed")}\n`,
  );
  return [base, ...scenarioCommits].join("");
};

beforeAll(() => {
  root = mkdtempSync(join(tmpdir(), "pre-push-hook-"));
  repo = join(root, "repo");
  bin = join(root, "bin");
  logPath = join(root, "fake.log");
  mkdirSync(repo);
  mkdirSync(bin);
  for (const toolName of ["npm", "npx"]) {
    const toolPath = join(bin, toolName);
    writeFileSync(toolPath, fakeToolScript(toolName));
    chmodSync(toolPath, 0o755);
  }
  git(["init", "-q", "-b", "main"]);
  const imported = spawnSync("git", ["fast-import", "--quiet"], { cwd: repo, input: buildFastImportStream(), encoding: "utf8", env: gitEnv() });
  if (imported.status !== 0) {
    throw new Error(`git fast-import failed: ${imported.stderr}`);
  }
  baseSha = git(["rev-parse", "refs/remotes/origin/main"]);
});

afterAll(() => {
  if (root !== "") {
    rmSync(root, { recursive: true, force: true });
  }
});

const runHook = (scenario: Scenario): { status: number; log: string[] } => {
  writeFileSync(logPath, "");
  const localSha = scenario.deleteOnly ? ZERO_SHA : SOME_SHA;
  const stdin = `refs/heads/feature ${localSha} refs/heads/feature ${baseSha}\n`;

  const result = spawnSync("sh", [hookPath], {
    cwd: repo,
    input: stdin,
    encoding: "utf8",
    env: {
      PATH: `${bin}:${process.env.PATH ?? ""}`,
      HOME: process.env.HOME ?? root,
      FAKE_LOG: logPath,
      FAKE_FAIL_PATTERN: scenario.failPattern,
    },
  });
  if (result.error) {
    throw result.error;
  }

  const log = readFileSync(logPath, "utf8")
    .split("\n")
    .filter((line) => line !== "");
  return { status: result.status ?? -1, log };
};

const runScenario = (scenario: Scenario, index: number): { status: number; log: string[] } => {
  git(["symbolic-ref", "HEAD", `refs/heads/scenario-${index}`]);
  if (scenario.createOriginMain) {
    return runHook(scenario);
  }
  git(["update-ref", "-d", "refs/remotes/origin/main"]);
  try {
    return runHook(scenario);
  } finally {
    git(["update-ref", "refs/remotes/origin/main", baseSha]);
  }
};

describe("pre-push hook", () => {
  it.each(scenarios.map((scenario, index) => ({ scenario, index })))("$scenario.name", ({ scenario, index }) => {
    const outcome = runScenario(scenario, index);
    expect(outcome.log).toEqual(scenario.expectedLog);
    if (scenario.expectedExitNonZero) {
      expect(outcome.status).not.toBe(0);
    } else {
      expect(outcome.status).toBe(0);
    }
  });
});
