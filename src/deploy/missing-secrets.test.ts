import { describe, expect, it } from "vitest";
import { findMissingRequiredSecrets, PAID_FEATURE_SECRET_NAMES } from "./missing-secrets";

const configuredValues = (): Record<string, string> =>
  Object.fromEntries(PAID_FEATURE_SECRET_NAMES.map((name) => [name, name.startsWith("LOGIN_THROTTLE_") ? "5" : "configured"]));

describe("findMissingRequiredSecrets", () => {
  it("reports no secrets when tenant authentication is off", () => {
    expect(findMissingRequiredSecrets({ tenantAuthEnabled: false, values: {} })).toEqual([]);
  });

  it("reports no secrets when tenant authentication is on and all paid feature secrets are present", () => {
    const values = configuredValues();

    expect(findMissingRequiredSecrets({ tenantAuthEnabled: true, values })).toEqual([]);
  });

  it("reports missing and empty paid feature secrets in contract order", () => {
    expect(
      findMissingRequiredSecrets({
        tenantAuthEnabled: true,
        values: {
          ...configuredValues(),
          STRIPE_SECRET_KEY: undefined,
          STRIPE_WEBHOOK_SECRET: "",
          SES_SECRET_ACCESS_KEY: undefined,
        },
      }),
    ).toEqual(["STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET", "SES_SECRET_ACCESS_KEY"]);
  });

  it("reports login throttle limits that are not positive integers", () => {
    expect(
      findMissingRequiredSecrets({
        tenantAuthEnabled: true,
        values: { ...configuredValues(), LOGIN_THROTTLE_IP_MAX_FAILURES: "0", LOGIN_THROTTLE_WINDOW_SECONDS: "1.5" },
      }),
    ).toEqual(["LOGIN_THROTTLE_IP_MAX_FAILURES", "LOGIN_THROTTLE_WINDOW_SECONDS"]);
  });

  it("does not report missing basic auth credentials", () => {
    const values: Record<string, string | undefined> = configuredValues();
    values.BASIC_AUTH_USERNAME = undefined;

    expect(
      findMissingRequiredSecrets({
        tenantAuthEnabled: true,
        values,
      }),
    ).toEqual([]);
  });
});
