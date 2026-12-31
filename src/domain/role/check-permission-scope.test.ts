import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { checkPermissionScope } from "./check-permission-scope";
import type { PermissionScope } from "./permission-scope";

const timestamp = "2026-12-27T00:00:00.000Z";
const users: Array<[User, readonly PermissionScope[], PermissionScope, "allowed" | "denied"]> = [
  [{ id: "super", tenantId: null, email: "super@example.com", role: "SuperAdmin", createdAt: timestamp }, [], "consultation", "allowed"],
  [{ id: "owner", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: timestamp }, [], "audit-log-view", "allowed"],
  [{ id: "member", tenantId: "tenant-a", email: "member@example.com", role: null, createdAt: timestamp }, ["procedure"], "procedure", "allowed"],
  [{ id: "member", tenantId: "tenant-a", email: "member@example.com", role: null, createdAt: timestamp }, ["procedure"], "consultation", "denied"],
  [{ id: "member", tenantId: "tenant-a", email: "member@example.com", role: null, createdAt: timestamp }, [], "procedure", "denied"],
];

describe("checkPermissionScope", () => {
  it.each(users)("returns %s", (user, grantedScopes, requiredScope, expected) => {
    expect(checkPermissionScope({ user, grantedScopes, requiredScope })).toBe(expected);
  });
});
