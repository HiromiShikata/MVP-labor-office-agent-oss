import { describe, expect, it } from "vitest";
import { buildUserSessionClearCookie, buildUserSessionSetCookie, readUserSessionCookie } from "./user-session-cookie";

describe("user session cookies", () => {
  it("reads the session cookie among other cookies", () => {
    const request = new Request("https://example.test", { headers: { Cookie: "theme=dark; __Host-session=token-value; x=y" } });
    expect(readUserSessionCookie(request)).toBe("token-value");
  });

  it.each([new Request("https://example.test"), new Request("https://example.test", { headers: { Cookie: "__Host-session=" } })])(
    "returns null when absent or empty",
    (request) => {
      expect(readUserSessionCookie(request)).toBeNull();
    },
  );

  it("builds secure set and clear cookies", () => {
    expect(buildUserSessionSetCookie("token-value", 604800)).toBe("__Host-session=token-value; Max-Age=604800; Path=/; Secure; HttpOnly; SameSite=Lax");
    expect(buildUserSessionClearCookie()).toBe("__Host-session=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax");
  });
});
