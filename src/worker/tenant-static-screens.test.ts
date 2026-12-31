import { describe, expect, it } from "vitest";
import app from "./index";

const env = {
  TENANT_AUTH_ENABLED: "true",
  ASSETS: { fetch: async () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } }) },
} as unknown as Parameters<typeof app.fetch>[1];

const request = (path: string, method = "GET") => app.fetch(new Request(`http://localhost${path}`, { method }), env);

describe("tenant authentication and screen files", () => {
  it.each(["/login", "/", "/manage/users", "/assets/index.js"])("serves %s without a session", async (path) => {
    const response = await request(path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<!doctype html>");
  });

  it.each([
    ["GET", "/api/me"],
    ["GET", "/api/users"],
    ["GET", "/api/consultations"],
    ["POST", "/login"],
  ])("refuses %s %s without a session", async (method, path) => {
    expect((await request(path, method)).status).toBe(401);
  });
});
