import { describe, expect, it } from "vitest";
import app from "./index";

const assets = { fetch: async () => new Response("<!doctype html>", { headers: { "content-type": "text/html" } }) };

const envWithWebScreens = (webScreensEnabled: string | undefined) =>
  ({
    TENANT_AUTH_ENABLED: "true",
    ...(webScreensEnabled === undefined ? {} : { WEB_SCREENS_ENABLED: webScreensEnabled }),
    ASSETS: assets,
  }) as unknown as Parameters<typeof app.fetch>[1];

const request = (env: Parameters<typeof app.fetch>[1], path: string, method = "GET") => app.fetch(new Request(`http://localhost${path}`, { method }), env);

describe("tenant authentication and screen files with the web screens enabled", () => {
  const env = envWithWebScreens("true");

  it.each(["/login", "/", "/manage/users", "/assets/index.js"])("serves %s without a session", async (path) => {
    const response = await request(env, path);
    expect(response.status).toBe(200);
    expect(await response.text()).toBe("<!doctype html>");
  });

  it.each([
    ["GET", "/api/me"],
    ["GET", "/api/users"],
    ["GET", "/api/consultations"],
    ["POST", "/login"],
  ])("refuses %s %s without a session", async (method, path) => {
    expect((await request(env, path, method)).status).toBe(401);
  });
});

describe("anonymous non-API GET with the web screens disabled, as on main", () => {
  it.each([
    ["unset", undefined],
    ["false", "false"],
  ])("answers 401 for /login and the app shell when the flag is %s", async (_name, flag) => {
    const env = envWithWebScreens(flag);
    expect((await request(env, "/login")).status).toBe(401);
    expect((await request(env, "/")).status).toBe(401);
    expect((await request(env, "/assets/index.js")).status).toBe(401);
  });
});
