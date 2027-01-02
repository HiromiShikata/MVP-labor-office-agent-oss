export const SSO_LOGIN_STATE_COOKIE_NAME = "__Host-sso-login-state";
export function readSsoLoginStateCookie(request: Request): string | null {
  const value =
    request.headers
      .get("Cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${SSO_LOGIN_STATE_COOKIE_NAME}=`))
      ?.slice(SSO_LOGIN_STATE_COOKIE_NAME.length + 1) ?? "";
  return value || null;
}
export function buildSsoLoginStateSetCookie(state: string, maxAgeSeconds: number) {
  return `${SSO_LOGIN_STATE_COOKIE_NAME}=${state}; Max-Age=${maxAgeSeconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}
