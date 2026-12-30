import { createServer, type Server } from "node:http";
import { describe, expect, it } from "vitest";
import { checkHealth, isHealthyStatus } from "./health-check";

const startHealthServer = async (status: number): Promise<{ server: Server; url: string }> => {
  const server = createServer((_request, response) => {
    response.writeHead(status);
    response.end();
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") {
    throw new Error("local health server did not expose a TCP address");
  }
  return { server, url: `http://127.0.0.1:${address.port}/health` };
};

const stopHealthServer = async (server: Server): Promise<void> => {
  await new Promise<void>((resolve, reject) => server.close((error) => (error ? reject(error) : resolve())));
};

describe("isHealthyStatus", () => {
  it.each([
    [200, true],
    [201, false],
    [301, false],
    [404, false],
    [500, false],
  ])("returns %s for status %s", (status, expected) => {
    expect(isHealthyStatus(status)).toBe(expected);
  });
});

describe("checkHealth", () => {
  it("returns healthy for a local server with status 200", async () => {
    const { server, url } = await startHealthServer(200);

    try {
      await expect(checkHealth(url)).resolves.toEqual({ ok: true, status: 200, error: null });
    } finally {
      await stopHealthServer(server);
    }
  });

  it("returns unhealthy with status 500 for a local server with status 500", async () => {
    const { server, url } = await startHealthServer(500);

    try {
      await expect(checkHealth(url)).resolves.toEqual({ ok: false, status: 500, error: null });
    } finally {
      await stopHealthServer(server);
    }
  });

  it("returns a non-empty error when the health server is unreachable", async () => {
    const { server, url } = await startHealthServer(200);
    await stopHealthServer(server);

    const result = await checkHealth(url);

    expect(result.ok).toBe(false);
    expect(result.status).toBeNull();
    expect(result.error).toEqual(expect.any(String));
    expect(result.error?.length).toBeGreaterThan(0);
  });
});
