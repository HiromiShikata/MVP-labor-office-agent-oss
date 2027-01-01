import { describe, expect, it } from "vitest";
import app from "./index";
import { tenantSubscriptionGate } from "./tenant-subscription-gate";

const request = (status: string | null, path = "/api/procedures") =>
  tenantSubscriptionGate({
    subscriptionRepository: { findByTenantId: async () => (status === null ? null : { tenantId: "tenant-a", status }) },
  } as never).request(path, {}, { TENANT_AUTH_ENABLED: "true" } as never);

describe("tenant subscription gate", () => {
  it.each([["active"], ["past_due"]])("allows business APIs for %s tenants", async (status) => {
    expect((await request(status)).status).not.toBe(403);
  });

  it.each([[null], ["none"], ["canceled"], ["unpaid"], ["incomplete"]])("returns a reasoned 403 for %s tenants", async (status) => {
    const response = await request(status);
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toEqual({ error: expect.any(String) });
  });

  it.each(["/api/auth/login", "/api/billing/subscription", "/api/auth/logout", "/api/tenant/data-export"])("does not gate %s", async (path) => {
    expect((await request("unpaid", path)).status).not.toBe(403);
  });

  it.each([[null], ["canceled"], ["unpaid"]])("does not gate the terms and application APIs for %s tenants", async (status) => {
    expect((await request(status, "/api/terms/current")).status).not.toBe(403);
    expect((await request(status, "/api/application/confirm")).status).not.toBe(403);
  });

  it("keeps the existing Basic auth behavior when tenant auth is disabled", async () => {
    const response = await app.request("/api/procedures", {}, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).toBe(401);
    const authenticated = await app.request("/api/procedures", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "false",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(authenticated.status).not.toBe(403);
  });
});
