import { describe, expect, it } from "vitest";
import app from "./index";
import {
  deserializeFixture,
  matrixFixtureImage,
  matrixPrincipalGroups,
  matrixPrincipals,
  matrixPublicRoutes,
  matrixRows,
  request,
  runMatrixPrincipalCase,
} from "./role-permission-matrix.helpers";

const shardGroups = matrixPrincipalGroups.filter((_, index) => index % 6 === 0);

describe("role operation permission matrix", { timeout: 120000 }, () => {
  it("covers every registered route with a literal matrix row", () => {
    const actual = (app as unknown as { routes: Array<{ method: string; path: string }> }).routes
      .filter((route) => route.path !== "/*" && route.method !== "ALL")
      .map((route) => `${route.method} ${route.path}`);
    expect(new Set(matrixRows.map((row) => row.route).concat([...matrixPublicRoutes] as `${string} ${string}`[]))).toEqual(new Set(actual));
    expect(matrixRows).toHaveLength(61);
    expect(matrixPrincipals).toHaveLength(30);
  });

  it.each(shardGroups)("$row.route ($name)", async ({ row, name }) => {
    await runMatrixPrincipalCase(row, name as (typeof matrixPrincipals)[number]);
  });

  it("rejects a user import row with a role when the caller lacks role-manage", async () => {
    const response = await request(deserializeFixture(matrixFixtureImage).db, "__Host-session=matrix-user-manage T", "/api/users/import", "POST", {
      csv: "name,email,role,organization\nImported,role-import@example.com,consultation-view-tenant,",
      confirm: true,
    });
    expect(response.status).toBe(422);
  });
});
