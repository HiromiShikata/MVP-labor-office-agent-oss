import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const worktreeRoot = resolve(process.cwd());
const tsx = resolve(worktreeRoot, "node_modules/.bin/tsx");
const tempDir = mkdtempSync(resolve(tmpdir(), "deploy-cli-test-"));
const workersDevOutputFile = resolve(tempDir, "deploy-output.txt");
const path = process.env.PATH ?? "";

afterAll(() => rmSync(tempDir, { recursive: true, force: true }));

const runCli = (args: string[], variables: Record<string, string | undefined> = {}) =>
  spawnSync(tsx, ["scripts/deploy/cli.ts", ...args], {
    cwd: worktreeRoot,
    env: Object.fromEntries(Object.entries({ PATH: path, ...variables }).filter(([, value]) => value !== undefined)),
    encoding: "utf8",
    timeout: 60000,
  });

describe("deploy CLI", { timeout: 60000 }, () => {
  it.each([
    { name: "resolves production mode", input: "DEPLOY_PRODUCTION", expected: "mode=production\n" },
    { name: "resolves dry-run mode for empty confirmation", input: "", expected: "mode=dry-run\n" },
    { name: "resolves dry-run mode for lowercase confirmation", input: "deploy_production", expected: "mode=dry-run\n" },
  ])("$name", ({ input, expected }) => {
    const result = runCli(["resolve-mode"], { CONFIRMATION_INPUT: input });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe(expected);
    expect(result.stderr).toBe("");
  });

  it("resolves empty settings", () => {
    const result = runCli(["resolve-settings"], {
      TENANT_AUTH_ENABLED_INPUT: "",
      TENANT_AUTH_ENABLED_VARIABLE: "",
      CUSTOM_ROUTE_INPUT: "",
      CUSTOM_ROUTE_VARIABLE: "",
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("tenant_auth_enabled=false\ncustom_route=\n");
    expect(result.stderr).toBe("");
  });

  it("lets the tenant auth input override the variable", () => {
    const result = runCli(["resolve-settings"], {
      TENANT_AUTH_ENABLED_INPUT: "true",
      TENANT_AUTH_ENABLED_VARIABLE: "false",
    });
    expect(result.status).toBe(0);
    expect(result.stdout).toContain("tenant_auth_enabled=true");
    expect(result.stderr).toBe("");
  });

  it("rejects an invalid tenant auth input", () => {
    const result = runCli(["resolve-settings"], { TENANT_AUTH_ENABLED_INPUT: "yes" });
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain("yes");
  });

  it.each([
    {
      name: "requires paid secrets when tenant authentication is enabled",
      variables: { TENANT_AUTH_ENABLED: "true", CLOUDFLARE_API_TOKEN: "token-value", CLOUDFLARE_ACCOUNT_ID: "account-value" },
      missing: ["SSO_SECRET_KEY", "STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SES_ACCESS_KEY_ID", "SES_SECRET_ACCESS_KEY"],
      status: 1,
    },
    {
      name: "accepts disabled tenant authentication with Cloudflare secrets",
      variables: { TENANT_AUTH_ENABLED: "false", CLOUDFLARE_API_TOKEN: "token-value", CLOUDFLARE_ACCOUNT_ID: "account-value" },
      missing: [],
      status: 0,
    },
    {
      name: "requires the Cloudflare API token",
      variables: { TENANT_AUTH_ENABLED: "false", CLOUDFLARE_ACCOUNT_ID: "account-value" },
      missing: ["CLOUDFLARE_API_TOKEN"],
      status: 1,
    },
  ])("$name", ({ variables, missing, status }) => {
    const result = runCli(["missing-secrets"], variables);
    expect(result.status).toBe(status);
    expect(result.stdout).toBe("");
    for (const name of missing) expect(result.stderr).toContain(name);
    expect(result.stderr).not.toContain("token-value");
    expect(result.stderr).not.toContain("account-value");
  });

  it.each([
    { name: "rejects a missing health URL", args: [] },
    { name: "rejects an unreachable health URL", args: ["http://127.0.0.1:1/health"] },
  ])("$name", ({ args }) => {
    const result = runCli(["health", ...args]);
    expect(result.status).not.toBe(0);
  });

  it("uses the custom route for the health URL", () => {
    const result = runCli(["health-url"], { CUSTOM_ROUTE: "app.example.com" });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("url=https://app.example.com/health\n");
    expect(result.stderr).toBe("");
  });

  it("uses the workers.dev URL from the deploy output", () => {
    writeFileSync(workersDevOutputFile, "https://labor-office-agent-mvp.example-sub.workers.dev");
    const result = runCli(["health-url"], { WORKERS_DEV_OUTPUT_FILE: workersDevOutputFile });
    expect(result.status).toBe(0);
    expect(result.stdout).toBe("url=https://labor-office-agent-mvp.example-sub.workers.dev/health\n");
    expect(result.stderr).toBe("");
  });

  it("rejects a health URL without a route or deploy output", () => {
    const result = runCli(["health-url"], { CUSTOM_ROUTE: "" });
    expect(result.status).not.toBe(0);
  });
});
