export const isLoggedOutShellRequest = (method: string, pathname: string): boolean =>
  (method === "GET" || method === "HEAD") && (pathname === "/" || pathname.startsWith("/legal/") || pathname.startsWith("/assets/"));
