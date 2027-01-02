import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { effectiveRoleOperations } from "./effective-role-operations";
import { ROLE_OPERATIONS } from "./role-operation";

const actor = (role: User["role"]) => ({ id: "u1", tenantId: "t1", role }) as User;

describe("effectiveRoleOperations", () => {
  it("gives a SuperAdmin no operations even when grants are stored", () => {
    expect(
      effectiveRoleOperations({
        actor: actor("SuperAdmin"),
        grantedScopes: ["consultation"],
        grantedOperations: [{ operation: "user-manage", visibility: "tenant" }],
      }),
    ).toEqual([]);
  });

  it("gives an Owner every operation tenant-wide", () => {
    expect(effectiveRoleOperations({ actor: actor("Owner"), grantedScopes: [], grantedOperations: [] })).toEqual(
      ROLE_OPERATIONS.map((operation) => ({ operation, visibility: "tenant" })),
    );
  });

  it("gives a role user only the granted operations", () => {
    expect(
      effectiveRoleOperations({
        actor: actor(null),
        grantedScopes: [],
        grantedOperations: [{ operation: "procedure-approve", visibility: "viewable-organizations" }],
      }),
    ).toEqual([{ operation: "procedure-approve", visibility: "viewable-organizations" }]);
  });

  it("keeps the widest visibility once when several roles grant the same operation", () => {
    expect(
      effectiveRoleOperations({
        actor: actor(null),
        grantedScopes: [],
        grantedOperations: [
          { operation: "user-manage", visibility: "viewable-organizations" },
          { operation: "user-manage", visibility: "tenant" },
        ],
      }),
    ).toEqual([{ operation: "user-manage", visibility: "tenant" }]);
  });
});
