import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import type { UserSession } from "../user/user-session";
import { userSessionResolve } from "./user-session-resolve";

const timestamp = "2026-12-27T00:00:00.000Z";
const user: User = { id: "u", tenantId: "t", email: "u@example.com", role: "Owner", createdAt: timestamp };
const session: UserSession = { tokenDigest: "digest", userId: "u", createdAt: timestamp, expiresAt: "2027-01-03T00:00:00.000Z" };
const ports = (stored: UserSession | null, found: User | null = user) => ({
  userRepository: { findByEmail: async () => null, findById: async () => found, create: async () => undefined },
  sessionRepository: { create: async () => undefined, findByTokenDigest: async () => stored, deleteByTokenDigest: async () => undefined },
  sessionTokenCodec: { issue: async () => ({ token: "", tokenDigest: "" }), digest: async () => "digest" },
});

describe("userSessionResolve", () => {
  it.each([
    [null, session, user, null],
    ["unknown", null, user, null],
    ["raw", { ...session, expiresAt: timestamp }, user, null],
    ["raw", { ...session, expiresAt: "2026-12-26T23:59:59.999Z" }, user, null],
    ["raw", session, null, null],
    ["raw", session, user, user],
  ])("resolves token state", async (token, stored, found, expected) => {
    await expect(userSessionResolve({ token, timestamp }, ports(stored, found))).resolves.toEqual(expected);
  });
});
