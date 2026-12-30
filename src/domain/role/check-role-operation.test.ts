import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { checkRoleOperation } from "./check-role-operation";
import { ROLE_OPERATION_LEGACY_SCOPES } from "./role-operation";

const actor = (role: User["role"]): User => ({
  id: "user-1",
  tenantId: "tenant-1",
  email: "user@example.com",
  role,
  createdAt: "2026-12-28T00:00:00Z",
});

const cases = [
  {
    name: "SuperAdmin is always allowed",
    input: {
      actor: actor("SuperAdmin"),
      grantedScopes: [],
      grantedOperations: [],
      operation: "data-upload",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
  {
    name: "Owner is always allowed",
    input: {
      actor: actor("Owner"),
      grantedScopes: [],
      grantedOperations: [],
      operation: "data-upload",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
  {
    name: "tenant grant covers tenant visibility",
    input: {
      actor: actor(null),
      grantedScopes: [],
      grantedOperations: [{ operation: "consultation-view", visibility: "tenant" }],
      operation: "consultation-view",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
  {
    name: "tenant grant covers viewable-organizations visibility",
    input: {
      actor: actor(null),
      grantedScopes: [],
      grantedOperations: [{ operation: "consultation-view", visibility: "tenant" }],
      operation: "consultation-view",
      visibility: "viewable-organizations",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
  {
    name: "viewable-organizations grant covers only viewable-organizations visibility",
    input: {
      actor: actor(null),
      grantedScopes: [],
      grantedOperations: [{ operation: "consultation-view", visibility: "viewable-organizations" }],
      operation: "consultation-view",
      visibility: "viewable-organizations",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
  {
    name: "viewable-organizations grant is refused for tenant visibility",
    input: {
      actor: actor(null),
      grantedScopes: [],
      grantedOperations: [{ operation: "consultation-view", visibility: "viewable-organizations" }],
      operation: "consultation-view",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "denied",
  },
  {
    name: "operation without a grant is refused without a legacy scope",
    input: {
      actor: actor(null),
      grantedScopes: [],
      grantedOperations: [],
      operation: "data-upload",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "denied",
  },
  {
    name: "legacy scope keeps its current meaning",
    input: {
      actor: actor(null),
      grantedScopes: ["consultation"],
      grantedOperations: [],
      operation: "consultation-view",
      visibility: "tenant",
      legacyScopes: ROLE_OPERATION_LEGACY_SCOPES,
    },
    expected: "allowed",
  },
] as const;

describe("checkRoleOperation", () => {
  it("returns the expected permission result for each role and scope case", () => {
    for (const testCase of cases) {
      expect(checkRoleOperation(testCase.input), testCase.name).toBe(testCase.expected);
    }
  });
});
