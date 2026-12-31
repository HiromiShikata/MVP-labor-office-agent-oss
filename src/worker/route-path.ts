export const routePathOf = (request: Request): string => {
  const pathname = new URL(request.url).pathname;
  try {
    return decodeURI(pathname);
  } catch {
    return pathname;
  }
};
