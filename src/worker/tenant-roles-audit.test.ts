import { describe, expect, it } from "vitest";
import app from "./index";

const disabled = { TENANT_AUTH_ENABLED: "false" } as never;
const enabled = { TENANT_AUTH_ENABLED: "true" } as never;

describe("tenant roles and audit routes", () => {
  it.each([
    ["GET", "/api/roles"],
    ["POST", "/api/roles"],
    ["PUT", "/api/roles/role-a"],
    ["DELETE", "/api/roles/role-a"],
    ["GET", "/api/users"],
    ["PUT", "/api/users/user-a/roles"],
    ["PUT", "/api/users/user-a/clients"],
    ["GET", "/api/audit-events"],
  ])("returns not_found for %s %s while the flag is off", async (method, path) => {
    const response = await app.request(
      path,
      { method, headers: { "content-type": "application/json" }, body: method === "GET" || method === "DELETE" ? undefined : "{}" },
      disabled,
    );
    expect(response.status).toBe(404);
    await expect(response.json()).resolves.toEqual({ error: "not_found" });
  });

  it.each([
    ["/api/roles", "user-and-role"],
    ["/api/audit-events", "audit-log-view"],
  ])("requires a session for %s when enabled", async (path) => {
    const response = await app.request(path, {}, enabled);
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ error: "unauthorized" });
  });

  it.each(["/health", "/api/notice"])("keeps %s public", async (path) => {
    const response = await app.request(path, {}, enabled);
    expect(response.status).toBe(200);
  });

  it("does not use Basic auth as a tenant session", async () => {
    const response = await app.request("/api/roles", { headers: { authorization: `Basic ${btoa("office:secret")}` } }, {
      TENANT_AUTH_ENABLED: "true",
      BASIC_AUTH_USERNAME: "office",
      BASIC_AUTH_PASSWORD: "secret",
    } as never);
    expect(response.status).toBe(401);
  });
});
