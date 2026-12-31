import { describe, expect, it } from "vitest";
import { PRODUCTION_DEPLOY_CONFIRMATION, resolveDeployMode } from "./production-target";

describe("resolveDeployMode", () => {
  it.each([
    [PRODUCTION_DEPLOY_CONFIRMATION, "production"],
    [undefined, "dry-run"],
    ["", "dry-run"],
    ["deploy_production", "dry-run"],
    [" DEPLOY_PRODUCTION", "dry-run"],
    ["production", "dry-run"],
    ["DEPLOY_PRODUCTION ", "dry-run"],
  ] as const)("resolves %s to %s", (confirmationInput, expectedMode) => {
    expect(resolveDeployMode(confirmationInput)).toBe(expectedMode);
  });
});
