import { describe, expect, it } from "vitest";
import { buildSsoLoginStateSetCookie, readSsoLoginStateCookie } from "./sso-login-state-cookie";

describe("SSO login state cookies", () => {
  it("reads the binding cookie among other cookies", () => {
    const request = new Request("https://example.test", { headers: { Cookie: "theme=dark; __Host-sso-login-state=state-value; x=y" } });
    expect(readSsoLoginStateCookie(request)).toBe("state-value");
  });

  it.each([new Request("https://example.test"), new Request("https://example.test", { headers: { Cookie: "__Host-sso-login-state=" } })])(
    "returns null when absent or empty",
    (request) => {
      expect(readSsoLoginStateCookie(request)).toBeNull();
    },
  );

  it("builds a short-lived secure http-only lax set cookie", () => {
    expect(buildSsoLoginStateSetCookie("state-value", 600)).toBe(
      "__Host-sso-login-state=state-value; Max-Age=600; Path=/; Secure; HttpOnly; SameSite=Lax",
    );
  });
});
