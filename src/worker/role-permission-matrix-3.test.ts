import { describe, it } from "vitest";
import { type MatrixPrincipal, matrixPrincipalGroups, runMatrixPrincipalCase } from "./role-permission-matrix.helpers";

const shardGroups = matrixPrincipalGroups.filter((_, index) => index % 6 === 3);

describe("role operation permission matrix", { timeout: 120000 }, () => {
  it.each(shardGroups)("$row.route ($name)", async ({ row, name }) => {
    await runMatrixPrincipalCase(row, name as MatrixPrincipal);
  });
});
