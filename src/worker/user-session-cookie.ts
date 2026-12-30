export const USER_SESSION_COOKIE_NAME = "__Host-session";
export function readUserSessionCookie(request: Request): string | null {
  const value =
    request.headers
      .get("Cookie")
      ?.split(";")
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${USER_SESSION_COOKIE_NAME}=`))
      ?.slice(USER_SESSION_COOKIE_NAME.length + 1) ?? "";
  return value || null;
}
export function buildUserSessionSetCookie(token: string, maxAgeSeconds: number) {
  return `${USER_SESSION_COOKIE_NAME}=${token}; Max-Age=${maxAgeSeconds}; Path=/; Secure; HttpOnly; SameSite=Lax`;
}
export function buildUserSessionClearCookie() {
  return `${USER_SESSION_COOKIE_NAME}=; Max-Age=0; Path=/; Secure; HttpOnly; SameSite=Lax`;
}
