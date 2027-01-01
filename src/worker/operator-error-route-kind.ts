import type { Context } from "hono";
import { matchedRoutes } from "hono/route";

export const operatorErrorRouteKind = (context: Context): string => {
  const endpoint = matchedRoutes(context)
    .filter((route) => route.method !== "ALL")
    .at(-1);
  return endpoint?.path ?? "unmatched";
};
