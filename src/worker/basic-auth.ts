export type BasicCredentials = { username: string; password: string };
export function isBasicAuthorized(header: string | null, expected: BasicCredentials): boolean {
  if (!header?.startsWith("Basic ")) return false;
  try {
    const decoded = atob(header.slice(6));
    const separator = decoded.indexOf(":");
    return separator >= 0 && decoded.slice(0, separator) === expected.username && decoded.slice(separator + 1) === expected.password;
  } catch {
    return false;
  }
}
