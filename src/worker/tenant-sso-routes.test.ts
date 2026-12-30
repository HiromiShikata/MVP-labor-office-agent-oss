import { describe, expect, it } from "vitest";
import app from "./index";

describe("tenant SSO routes", () => {
  it.each([
    ["GET", "/api/tenant/sso-connection"],
    ["PUT", "/api/tenant/sso-connection"],
    ["GET", "/api/auth/sso/start?tenantId=tenant-a"],
    ["GET", "/api/auth/sso/callback?state=state&code=code"],
  ])("returns not_found for %s %s while tenant auth is disabled", async (method, path) => {
    const response = await app.request(
      path,
      { method, body: method === "PUT" ? JSON.stringify({}) : undefined, headers: method === "PUT" ? { "content-type": "application/json" } : undefined },
      { TENANT_AUTH_ENABLED: "false" } as never,
    );
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
  });

  it("keeps Basic auth behavior unchanged while the flag is disabled", async () => {
    const response = await app.request("/api/consultations?clientId=client-a", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).not.toBe(404);
  });
});
