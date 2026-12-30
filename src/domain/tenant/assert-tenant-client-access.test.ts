import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { checkTenantClientAccess } from "./assert-tenant-client-access";

const timestamp = "2026-12-27T00:00:00.000Z";
const users: Array<[User, string | null, "allowed" | "denied"]> = [
  [{ id: "s", tenantId: null, email: "s@example.com", role: "SuperAdmin", createdAt: timestamp }, "other", "allowed"],
  [{ id: "s", tenantId: null, email: "s@example.com", role: "SuperAdmin", createdAt: timestamp }, null, "allowed"],
  [{ id: "o", tenantId: "tenant-a", email: "o@example.com", role: "Owner", createdAt: timestamp }, "tenant-a", "allowed"],
  [{ id: "o", tenantId: "tenant-a", email: "o@example.com", role: "Owner", createdAt: timestamp }, "tenant-b", "denied"],
  [{ id: "o", tenantId: "tenant-a", email: "o@example.com", role: "Owner", createdAt: timestamp }, null, "denied"],
];

describe("checkTenantClientAccess", () => {
  it.each(users)("returns %s", (user, clientTenantId, expected) => {
    expect(checkTenantClientAccess(user, clientTenantId)).toBe(expected);
  });
});
