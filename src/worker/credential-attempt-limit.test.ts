import { describe, expect, it, vi } from "vitest";
import { type CredentialAttemptLimitBindings, credentialAttemptRejection } from "./credential-attempt-limit";

type Call = { binding: string; key: string };
const bindingsRecording = (calls: Call[], successByBinding: Record<string, boolean> = {}) => {
  const limiter = (binding: string) => ({
    limit: async ({ key }: { key: string }) => {
      calls.push({ binding, key });
      return { success: successByBinding[binding] ?? true };
    },
  });
  return {
    LOGIN_PAIR_RATE_LIMITER: limiter("LOGIN_PAIR_RATE_LIMITER"),
    LOGIN_IP_RATE_LIMITER: limiter("LOGIN_IP_RATE_LIMITER"),
    SSO_START_IP_RATE_LIMITER: limiter("SSO_START_IP_RATE_LIMITER"),
  } as CredentialAttemptLimitBindings;
};
const loginRequest = (body: unknown, ip = "203.0.113.7") =>
  new Request("http://localhost/api/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json", "cf-connecting-ip": ip },
    body: JSON.stringify(body),
  });

describe("credentialAttemptRejection", () => {
  it("counts a login by the address and by the address and normalised email pair", async () => {
    const calls: Call[] = [];
    const rejection = await credentialAttemptRejection(loginRequest({ email: "  User@Example.COM ", password: "x" }), {
      env: {},
      bindings: bindingsRecording(calls),
    });
    expect(rejection).toBeNull();
    expect(calls).toEqual([
      { binding: "LOGIN_IP_RATE_LIMITER", key: JSON.stringify(["203.0.113.7"]) },
      { binding: "LOGIN_PAIR_RATE_LIMITER", key: JSON.stringify(["203.0.113.7", "user@example.com"]) },
    ]);
  });

  it("refuses with 429 before any credential check when the address limit is exceeded", async () => {
    const calls: Call[] = [];
    const rejection = await credentialAttemptRejection(loginRequest({ email: "a@example.com", password: "x" }), {
      env: {},
      bindings: bindingsRecording(calls, { LOGIN_IP_RATE_LIMITER: false }),
    });
    expect(rejection?.status).toBe(429);
    expect(calls.map((call) => call.binding)).toEqual(["LOGIN_IP_RATE_LIMITER"]);
  });

  it("counts a login sent to a percent-encoded path as a login", async () => {
    const calls: Call[] = [];
    const request = new Request("http://localhost/api/auth/%6cogin", {
      method: "POST",
      headers: { "content-type": "application/json", "cf-connecting-ip": "203.0.113.7" },
      body: JSON.stringify({ email: "a@example.com", password: "x" }),
    });
    const rejection = await credentialAttemptRejection(request, { env: {}, bindings: bindingsRecording(calls, { LOGIN_IP_RATE_LIMITER: false }) });
    expect(rejection?.status).toBe(429);
    expect(calls.map((call) => call.binding)).toEqual(["LOGIN_IP_RATE_LIMITER"]);
  });

  it("counts an SSO start sent to a percent-encoded path", async () => {
    const calls: Call[] = [];
    const request = new Request("http://localhost/api/auth/sso/%73tart", { method: "GET", headers: { "cf-connecting-ip": "203.0.113.9" } });
    const rejection = await credentialAttemptRejection(request, { env: {}, bindings: bindingsRecording(calls, { SSO_START_IP_RATE_LIMITER: false }) });
    expect(rejection?.status).toBe(429);
  });

  it("refuses with 429 when the address and email pair limit is exceeded", async () => {
    const calls: Call[] = [];
    const rejection = await credentialAttemptRejection(loginRequest({ email: "a@example.com", password: "x" }), {
      env: {},
      bindings: bindingsRecording(calls, { LOGIN_PAIR_RATE_LIMITER: false }),
    });
    expect(rejection?.status).toBe(429);
  });

  it("counts an SSO start only by address", async () => {
    const calls: Call[] = [];
    const request = new Request("http://localhost/api/auth/sso/start?tenantId=t", { headers: { "cf-connecting-ip": "203.0.113.9" } });
    expect(await credentialAttemptRejection(request, { env: {}, bindings: bindingsRecording(calls) })).toBeNull();
    expect(calls).toEqual([{ binding: "SSO_START_IP_RATE_LIMITER", key: JSON.stringify(["203.0.113.9"]) }]);
  });

  it("refuses an SSO start over its address limit with 429", async () => {
    const request = new Request("http://localhost/api/auth/sso/start?tenantId=t", { headers: { "cf-connecting-ip": "203.0.113.9" } });
    const rejection = await credentialAttemptRejection(request, {
      env: {},
      bindings: bindingsRecording([], { SSO_START_IP_RATE_LIMITER: false }),
    });
    expect(rejection?.status).toBe(429);
  });

  it("does not count requests to other paths", async () => {
    const calls: Call[] = [];
    const request = new Request("http://localhost/api/consultations", { method: "POST", headers: { "cf-connecting-ip": "203.0.113.9" } });
    expect(await credentialAttemptRejection(request, { env: {}, bindings: bindingsRecording(calls) })).toBeNull();
    expect(calls).toEqual([]);
  });

  it("refuses with 503 and logs when a binding is missing in production", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const rejection = await credentialAttemptRejection(loginRequest({ email: "a@example.com", password: "x" }), {
      env: {},
      bindings: { LOGIN_IP_RATE_LIMITER: { limit: async () => ({ success: true }) } } as unknown as CredentialAttemptLimitBindings,
    });
    expect(rejection?.status).toBe(503);
    expect(error).toHaveBeenCalled();
    error.mockRestore();
  });

  it("runs without limits only when the explicit local opt-out is set", async () => {
    const calls: Call[] = [];
    const rejection = await credentialAttemptRejection(loginRequest({ email: "a@example.com", password: "x" }), {
      env: { CREDENTIAL_ATTEMPT_LIMIT: "disabled" },
      bindings: undefined,
    });
    expect(rejection).toBeNull();
    expect(calls).toEqual([]);
  });
});
