import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { findMissingRequiredSecrets, PAID_FEATURE_SECRET_NAMES } from "./missing-secrets";

const sourceRoot = fileURLToPath(new URL("..", import.meta.url));

const envNamesReadBySource = (): Set<string> => {
  const names = new Set<string>();
  const visit = (directory: string): void => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) visit(path);
      else if (entry.name.endsWith(".ts") && !entry.name.endsWith(".test.ts")) {
        for (const match of readFileSync(path, "utf8").matchAll(/\benv\.([A-Z][A-Z0-9_]*)\b/g)) names.add(match[1]);
      }
    }
  };
  visit(sourceRoot);
  return names;
};

const envNamesNotRequiredForTenantAuth = [
  "AI", // Workers AI binding
  "DB", // D1 binding
  "BASIC_AUTH_USERNAME", // optional basic auth, not tied to tenant authentication
  "BASIC_AUTH_PASSWORD", // optional basic auth, not tied to tenant authentication
  "CLIENT_CREDENTIALS", // optional client credentials list
  "EVAL_TOKEN", // read only by the separate evaluation Worker
  "XDG_CACHE_HOME", // read only by local evaluation tooling
];

describe("findMissingRequiredSecrets", () => {
  it("reports no secrets when tenant authentication is off", () => {
    expect(findMissingRequiredSecrets({ tenantAuthEnabled: false, values: {} })).toEqual([]);
  });

  it("reports no secrets when tenant authentication is on and all required secrets are present", () => {
    const values = Object.fromEntries(PAID_FEATURE_SECRET_NAMES.map((name) => [name, "configured"]));

    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values })).toEqual([]);
  });

  it("reports a missing and an empty required secret", () => {
    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values: { SSO_SECRET_KEY: undefined } })).toEqual(["SSO_SECRET_KEY"]);
    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values: { SSO_SECRET_KEY: "" } })).toEqual(["SSO_SECRET_KEY"]);
  });

  it("does not report missing basic auth credentials", () => {
    const values: Record<string, string | undefined> = { SSO_SECRET_KEY: "configured", BASIC_AUTH_USERNAME: undefined };

    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values })).toEqual([]);
  });

  it("requires only the secrets the source reads", () => {
    const read = envNamesReadBySource();

    for (const name of PAID_FEATURE_SECRET_NAMES) expect(read.has(name), `${name} is required but the source does not read it`).toBe(true);
  });

  it("classifies every env name the source reads as required or not required", () => {
    const read = envNamesReadBySource();
    const required = new Set(PAID_FEATURE_SECRET_NAMES);
    const notRequired = new Set(envNamesNotRequiredForTenantAuth);
    const unclassified = [...read].filter((name) => !required.has(name) && !notRequired.has(name));
    const staleClassification = [...notRequired].filter((name) => !read.has(name));

    expect(unclassified, "new env reads must be added to the required list or to envNamesNotRequiredForTenantAuth").toEqual([]);
    expect(staleClassification, "remove names the source no longer reads").toEqual([]);
  });
});
