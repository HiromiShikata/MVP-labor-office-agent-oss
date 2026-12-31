import { readFileSync } from "node:fs";
import { resolveDeploySettings } from "../../src/deploy/deploy-settings";
import { extractWorkersDevUrl, resolveHealthUrl } from "../../src/deploy/deployed-url";
import { checkHealth } from "../../src/deploy/health-check";
import { findMissingRequiredSecrets, PAID_FEATURE_SECRET_NAMES } from "../../src/deploy/missing-secrets";
import { resolveDeployMode } from "../../src/deploy/production-target";

const requiredSecretNames = ["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID", ...PAID_FEATURE_SECRET_NAMES];

const fail = (error: unknown): never => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
  throw error;
};

const run = async (): Promise<void> => {
  const [command, url] = process.argv.slice(2);

  if (command === "resolve-mode") {
    console.log(`mode=${resolveDeployMode(process.env.CONFIRMATION_INPUT)}`);
    return;
  }

  if (command === "resolve-settings") {
    const settings = resolveDeploySettings({
      tenantAuthEnabledInput: process.env.TENANT_AUTH_ENABLED_INPUT ?? "",
      tenantAuthEnabledVariable: process.env.TENANT_AUTH_ENABLED_VARIABLE ?? "",
      customRouteInput: process.env.CUSTOM_ROUTE_INPUT ?? "",
      customRouteVariable: process.env.CUSTOM_ROUTE_VARIABLE ?? "",
    });
    console.log(`tenant_auth_enabled=${settings.tenantAuthEnabled}`);
    console.log(`custom_route=${settings.customRoute ?? ""}`);
    return;
  }

  if (command === "missing-secrets") {
    const tenantAuthEnabled = process.env.TENANT_AUTH_ENABLED === "true";
    const values = Object.fromEntries(requiredSecretNames.map((name) => [name, process.env[name]]));
    const missingNames = [
      ...findMissingRequiredSecrets({ tenantAuthEnabled, values }),
      ...(process.env.CLOUDFLARE_API_TOKEN ? [] : ["CLOUDFLARE_API_TOKEN"]),
      ...(process.env.CLOUDFLARE_ACCOUNT_ID ? [] : ["CLOUDFLARE_ACCOUNT_ID"]),
    ];
    if (missingNames.length > 0) {
      console.error(`Missing secrets: ${missingNames.join(", ")}`);
      process.exitCode = 1;
    }
    return;
  }

  if (command === "health") {
    if (!url) fail(new Error("Health URL is required"));
    const result = await checkHealth(url);
    if (!result.ok) {
      console.error(`Health check failed: ${result.status ?? result.error}`);
      process.exitCode = 1;
    }
    return;
  }

  if (command === "health-url") {
    const customRoute = process.env.CUSTOM_ROUTE || null;
    if (customRoute) {
      console.log(`url=${resolveHealthUrl({ customRoute, workersDevUrl: null })}`);
      return;
    }

    const outputFile = process.env.WORKERS_DEV_OUTPUT_FILE;
    if (!outputFile) {
      fail(new Error("WORKERS_DEV_OUTPUT_FILE is required"));
      return;
    }
    const workersDevUrl = extractWorkersDevUrl(readFileSync(outputFile, { encoding: "utf8" }));
    console.log(`url=${resolveHealthUrl({ customRoute: null, workersDevUrl })}`);
    return;
  }

  fail(new Error(`Unknown deploy command: ${command ?? ""}`));
};

run().catch((error: unknown) => {
  if (process.exitCode !== 1) fail(error);
});
