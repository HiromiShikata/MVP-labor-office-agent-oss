const clientCompanyUserRoutes: ReadonlyArray<{ method: string; path: RegExp }> = [
  { method: "GET", path: /^\/api\/auth\/me$/ },
  { method: "POST", path: /^\/api\/consultations$/ },
  { method: "GET", path: /^\/api\/consultations$/ },
  { method: "GET", path: /^\/api\/consultations\/[^/]+$/ },
  { method: "POST", path: /^\/api\/employee-events$/ },
  { method: "GET", path: /^\/api\/procedures$/ },
  { method: "GET", path: /^\/api\/procedures\/[^/]+$/ },
  { method: "GET", path: /^\/api\/employees$/ },
];

export const isClientCompanyUserRouteAllowed = (method: string, path: string): boolean =>
  clientCompanyUserRoutes.some((route) => route.method === method && route.path.test(path));
