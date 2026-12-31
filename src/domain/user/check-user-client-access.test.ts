import { describe, expect, it } from "vitest";
import { checkUserClientAccess } from "./check-user-client-access";
import type { User } from "./user";

const timestamp = "2026-12-27T00:00:00.000Z";
const users: Array<[User, string | null, readonly string[], string, "allowed" | "denied"]> = [
  [{ id: "s", tenantId: null, email: "s@example.com", role: "SuperAdmin", createdAt: timestamp }, null, [], "client-b", "allowed"],
  [{ id: "o", tenantId: "tenant-a", email: "o@example.com", role: "Owner", createdAt: timestamp }, "tenant-a", [], "client-a", "allowed"],
  [{ id: "o", tenantId: "tenant-a", email: "o@example.com", role: "Owner", createdAt: timestamp }, "tenant-b", [], "client-b", "denied"],
  [{ id: "m", tenantId: "tenant-a", email: "m@example.com", role: null, createdAt: timestamp }, "tenant-a", ["client-a"], "client-a", "allowed"],
  [{ id: "m", tenantId: "tenant-a", email: "m@example.com", role: null, createdAt: timestamp }, "tenant-a", ["client-a"], "client-b", "denied"],
  [{ id: "m", tenantId: "tenant-a", email: "m@example.com", role: null, createdAt: timestamp }, "tenant-b", ["client-b"], "client-b", "denied"],
  [{ id: "m", tenantId: "tenant-a", email: "m@example.com", role: null, createdAt: timestamp }, null, ["client-a"], "client-a", "denied"],
];

describe("checkUserClientAccess", () => {
  it.each(users)("returns %s", (user, clientTenantId, viewableClientIds, clientId, expected) => {
    expect(checkUserClientAccess({ user, clientTenantId, viewableClientIds, clientId })).toBe(expected);
  });
});
