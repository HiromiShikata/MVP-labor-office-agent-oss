import { describe, expect, it } from "vitest";
import { LOGIN_BODY_LIMIT_BYTES, OTHER_BODY_LIMIT_BYTES, requestBodySizeRejection } from "./request-body-limit";

const postWith = (path: string, body: string, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body });

describe("requestBodySizeRejection", () => {
  it("uses 16 KiB for login and 1 MiB for other requests", () => {
    expect(LOGIN_BODY_LIMIT_BYTES).toBe(16 * 1024);
    expect(OTHER_BODY_LIMIT_BYTES).toBe(1024 * 1024);
  });

  it.each([
    { name: "login body exactly at the limit is accepted", path: "/api/auth/login", size: LOGIN_BODY_LIMIT_BYTES, status: null },
    { name: "login body one byte over the limit is refused", path: "/api/auth/login", size: LOGIN_BODY_LIMIT_BYTES + 1, status: 413 },
    { name: "other body exactly at the limit is accepted", path: "/api/consultations", size: OTHER_BODY_LIMIT_BYTES, status: null },
    { name: "other body one byte over the limit is refused", path: "/api/consultations", size: OTHER_BODY_LIMIT_BYTES + 1, status: 413 },
    { name: "a body over the login limit is accepted on a non-login path", path: "/api/consultations", size: LOGIN_BODY_LIMIT_BYTES + 1, status: null },
    { name: "an encoded login path gets the login limit", path: "/api/auth/%6cogin", size: LOGIN_BODY_LIMIT_BYTES + 1, status: 413 },
  ])("$name", async ({ path, size, status }) => {
    const request = postWith(path, "a".repeat(size));
    const rejection = await requestBodySizeRejection(request);
    expect(rejection?.status ?? null).toBe(status);
  });

  it("refuses a declared Content-Length over the limit without reading the body", async () => {
    const request = postWith("/api/consultations", "{}", { "content-length": String(OTHER_BODY_LIMIT_BYTES + 1) });
    const rejection = await requestBodySizeRejection(request);
    expect(rejection?.status).toBe(413);
  });

  it("refuses an undeclared body whose actual size is over the limit", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("a".repeat(LOGIN_BODY_LIMIT_BYTES + 1)));
        controller.close();
      },
    });
    const request = new Request("http://localhost/api/auth/login", { method: "POST", body: stream, duplex: "half" } as RequestInit);
    const rejection = await requestBodySizeRejection(request);
    expect(rejection?.status).toBe(413);
  });

  it("leaves the body readable by the handler when it is accepted", async () => {
    const request = postWith("/api/consultations", JSON.stringify({ subject: "s", body: "b" }));
    expect(await requestBodySizeRejection(request)).toBeNull();
    await expect(request.json()).resolves.toEqual({ subject: "s", body: "b" });
  });

  it("does not limit requests without a body", async () => {
    expect(await requestBodySizeRejection(new Request("http://localhost/api/consultations", { method: "GET" }))).toBeNull();
  });
});
