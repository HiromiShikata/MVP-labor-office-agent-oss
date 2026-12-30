import { describe, expect, it } from "vitest";
import app from "./index";

describe("health authentication", () => {
  it.each([
    { path: "/health", expectedStatus: 200 },
    { path: "/api/notice", expectedStatus: 401 },
    { path: "/health", expectedStatus: 500, env: {} },
  ])(
    "returns $expectedStatus for $path without credentials when tenant authentication is off",
    async ({ path, expectedStatus, env = { BASIC_AUTH_USERNAME: "office", BASIC_AUTH_PASSWORD: "secret" } }) => {
      const response = await app.request(path, {}, { TENANT_AUTH_ENABLED: "false", ...env } as never);

      expect(response.status).toBe(expectedStatus);
    },
  );
});
