import { describe, expect, it } from "vitest";
import { findMissingRequiredSecrets, PAID_FEATURE_SECRET_NAMES } from "./missing-secrets";

describe("findMissingRequiredSecrets", () => {
  it("reports no secrets when tenant authentication is off", () => {
    expect(findMissingRequiredSecrets({ tenantAuthEnabled: false, values: {} })).toEqual([]);
  });

  it("reports no secrets when tenant authentication is on and all paid feature secrets are present", () => {
    const values = Object.fromEntries(PAID_FEATURE_SECRET_NAMES.map((name) => [name, "configured"]));

    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values })).toEqual([]);
  });

  it("reports missing and empty paid feature secrets in contract order", () => {
    expect(
      findMissingRequiredSecrets({
        tenantAuthEnabled: true,
        values: {
          SSO_SECRET_KEY: "configured",
          STRIPE_SECRET_KEY: undefined,
          STRIPE_WEBHOOK_SECRET: "",
          SES_ACCESS_KEY_ID: "configured",
          SES_SECRET_ACCESS_KEY: undefined,
        },
      }),
    ).toEqual(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SES_SECRET_ACCESS_KEY"]);
  });

  it("does not report missing basic auth credentials", () => {
    const values: Record<string, string | undefined> = Object.fromEntries(PAID_FEATURE_SECRET_NAMES.map((name) => [name, "configured"]));
    values.BASIC_AUTH_USERNAME = undefined;

    expect(
      findMissingRequiredSecrets({
        tenantAuthEnabled: true,
        values,
      }),
    ).toEqual([]);
  });
});
