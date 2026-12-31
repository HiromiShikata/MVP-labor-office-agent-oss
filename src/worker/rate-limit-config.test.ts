import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { experimental_readRawConfig } from "wrangler";

describe("credential attempt rate limit configuration", () => {
  it("production wrangler config declares the three agreed bindings in the 96001xx namespace range", () => {
    const { rawConfig } = experimental_readRawConfig({ config: fileURLToPath(new URL("../../wrangler.toml", import.meta.url)) });
    expect(rawConfig.ratelimits).toEqual([
      { name: "LOGIN_PAIR_RATE_LIMITER", namespace_id: "9600101", simple: { limit: 10, period: 60 } },
      { name: "LOGIN_IP_RATE_LIMITER", namespace_id: "9600102", simple: { limit: 60, period: 60 } },
      { name: "SSO_START_IP_RATE_LIMITER", namespace_id: "9600103", simple: { limit: 60, period: 60 } },
    ]);
  });

  it("production wrangler config does not set the local opt-out", () => {
    const { rawConfig } = experimental_readRawConfig({ config: fileURLToPath(new URL("../../wrangler.toml", import.meta.url)) });
    expect(rawConfig.vars?.CREDENTIAL_ATTEMPT_LIMIT).toBeUndefined();
  });
});
