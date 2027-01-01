import { describe, expect, it } from "vitest";
import app from "./index";
import { isLoggedOutShellRequest } from "./logged-out-shell";

describe("isLoggedOutShellRequest", () => {
  it.each([
    ["GET", "/", true],
    ["HEAD", "/legal/terms", true],
    ["GET", "/legal/privacy", true],
    ["GET", "/assets/index-abc.js", true],
    ["GET", "/admin/consultations", false],
    ["GET", "/api/consultations", false],
    ["GET", "/legal", false],
    ["POST", "/legal/terms", false],
    ["POST", "/", false],
  ])("%s %s is a logged-out shell request: %s", (method, pathname, expected) => {
    expect(isLoggedOutShellRequest(method, pathname)).toBe(expected);
  });
});

describe("worker without a session while tenant authentication is enabled", () => {
  const env = {
    DB: {},
    TENANT_AUTH_ENABLED: "true",
    CREDENTIAL_ATTEMPT_LIMIT: "disabled",
    ASSETS: { fetch: async (request: Request) => new Response(`shell for ${new URL(request.url).pathname}`, { status: 200 }) },
  } as never;

  it.each(["/", "/legal/terms", "/legal/privacy", "/legal/specified-commercial-transactions", "/assets/index-abc.js"])(
    "serves %s without a session",
    async (path) => {
      const response = await app.request(path, { method: "GET" }, env);
      expect(response.status).toBe(200);
      expect(await response.text()).toBe(`shell for ${path}`);
    },
  );

  it.each(["/admin/consultations", "/api/consultations", "/api/me"])("still requires a session for %s", async (path) => {
    const response = await app.request(path, { method: "GET" }, env);
    expect(response.status).toBe(401);
  });

  it("does not serve the legal pages for a write request", async () => {
    const response = await app.request("/legal/terms", { method: "POST" }, env);
    expect(response.status).toBe(401);
  });
});
