import { Hono } from "hono";
import { describe, expect, it } from "vitest";
import { operatorErrorRouteKind } from "./operator-error-route-kind";

const routeKindOf = async (path: string, failIn: "middleware" | "handler") => {
  const kinds: string[] = [];
  const app = new Hono();
  app.use("/*", async (_context, next) => {
    if (failIn === "middleware") throw new Error("middleware failed");
    await next();
  });
  app.get("/api/items/:id", () => {
    if (failIn === "handler") throw new Error("handler failed");
    return new Response("ok");
  });
  app.onError((_error, context) => {
    kinds.push(operatorErrorRouteKind(context));
    return context.text("failed", 500);
  });
  await app.request(path);
  return kinds;
};

describe("operatorErrorRouteKind", () => {
  it.each([
    {
      name: "an error thrown by shared middleware stores the endpoint pattern without its id",
      path: "/api/items/123",
      failIn: "middleware" as const,
      expected: ["/api/items/:id"],
    },
    {
      name: "an error thrown by the endpoint stores the endpoint pattern without its id",
      path: "/api/items/456",
      failIn: "handler" as const,
      expected: ["/api/items/:id"],
    },
    { name: "a request that reaches no endpoint stores unmatched", path: "/api/none", failIn: "middleware" as const, expected: ["unmatched"] },
  ])("$name", async ({ path, failIn, expected }) => {
    await expect(routeKindOf(path, failIn)).resolves.toEqual(expected);
  });
});
