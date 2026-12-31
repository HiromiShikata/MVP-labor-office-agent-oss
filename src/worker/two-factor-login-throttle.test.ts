import { describe, expect, it } from "vitest";
import app from "./index";

const jsonRequest = (path: string, body: unknown, env: Record<string, string> = {}) =>
  app.request(
    path,
    {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Basic ${btoa("office:secret")}` },
      body: JSON.stringify(body),
    },
    {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
      ...env,
    } as never,
  );

const emptyDatabase = {
  prepare: () => ({
    bind: () => ({ first: async () => null, all: async () => ({ results: [] }), run: async () => ({ success: true }) }),
    first: async () => null,
    all: async () => ({ results: [] }),
    run: async () => ({ success: true }),
  }),
  batch: async () => [],
};

describe("two-factor routes and login throttling", () => {
  it.each([
    ["POST /api/two-factor/enrollment", "/api/two-factor/enrollment", {}],
    ["POST /api/two-factor/enrollment/confirm", "/api/two-factor/enrollment/confirm", { code: "123456" }],
    ["POST /api/two-factor/disable", "/api/two-factor/disable", { password: "password", code: "123456" }],
    ["POST /api/auth/login/two-factor", "/api/auth/login/two-factor", { challengeToken: "token", code: "123456" }],
  ] as const)("returns the flag-off not_found response for %s", async (_name, path, body) => {
    const response = await jsonRequest(path, body);
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe(JSON.stringify({ error: "not_found" }));
  });

  it("leaves the existing login response unchanged when the flag is off", async () => {
    const response = await jsonRequest("/api/auth/login", { email: "unknown@example.test", password: "wrong" });
    expect(response.status).toBe(404);
    await expect(response.text()).resolves.toBe(JSON.stringify({ error: "not_found" }));
  });

  it.each([
    "TWO_FACTOR_SECRET_KEY",
    "TWO_FACTOR_ISSUER",
    "LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES",
    "LOGIN_THROTTLE_IP_MAX_FAILURES",
    "LOGIN_THROTTLE_WINDOW_SECONDS",
    "LOGIN_THROTTLE_LOCK_SECONDS",
  ] as const)(
    "rejects an enabled request with setting_missing when %s is absent",
    async (missingSetting) => {
      const settings = {
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
        TWO_FACTOR_ISSUER: "Labor Office",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      };
      delete settings[missingSetting];
      const response = await jsonRequest("/api/auth/login", { email: "user@example.test", password: "password" }, { ...settings, DB: emptyDatabase } as never);
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: "setting_missing", setting: missingSetting });
    },
    30000,
  );

  it.each([
    ["TWO_FACTOR_SECRET_KEY", "not-base64-32-bytes"],
    ["TWO_FACTOR_ISSUER", ""],
    ["LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES", "0"],
    ["LOGIN_THROTTLE_IP_MAX_FAILURES", "-1"],
    ["LOGIN_THROTTLE_WINDOW_SECONDS", "nope"],
    ["LOGIN_THROTTLE_LOCK_SECONDS", "1.5"],
  ] as const)(
    "rejects an enabled request with setting_invalid for %s",
    async (setting, value) => {
      const settings = {
        TENANT_AUTH_ENABLED: "true",
        CREDENTIAL_ATTEMPT_LIMIT: "disabled",
        TWO_FACTOR_SECRET_KEY: btoa("12345678901234567890123456789012"),
        TWO_FACTOR_ISSUER: "Labor Office",
        LOGIN_THROTTLE_ACCOUNT_MAX_FAILURES: "5",
        LOGIN_THROTTLE_IP_MAX_FAILURES: "5",
        LOGIN_THROTTLE_WINDOW_SECONDS: "60",
        LOGIN_THROTTLE_LOCK_SECONDS: "300",
      };
      settings[setting] = value;
      const response = await jsonRequest("/api/auth/login", { email: "user@example.test", password: "password" }, { ...settings, DB: emptyDatabase } as never);
      expect(response.status).toBe(500);
      await expect(response.json()).resolves.toEqual({ error: "setting_invalid", setting });
    },
    30000,
  );
});
