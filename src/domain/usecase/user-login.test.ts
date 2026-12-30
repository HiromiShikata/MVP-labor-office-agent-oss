import { describe, expect, it } from "vitest";
import type { User } from "../user/user";
import { userLogin } from "./user-login";

const timestamp = "2026-12-27T00:00:00.000Z";
const user: User = { id: "user-1", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: timestamp };
const makePorts = (found: { user: User; passwordHash: string } | null, verified: boolean) => {
  const sessions: unknown[] = [];
  const verifyInputs: Array<string | null> = [];
  return {
    sessions,
    verifyInputs,
    ports: {
      userRepository: { findByEmail: async () => found, findById: async () => user, create: async () => undefined },
      sessionRepository: {
        create: async (session: unknown) => {
          sessions.push(session);
        },
        findByTokenDigest: async () => null,
        deleteByTokenDigest: async () => undefined,
      },
      passwordHasher: {
        hash: async () => "hash",
        verify: async (_password: string, hash: string | null) => {
          verifyInputs.push(hash);
          return verified;
        },
      },
      sessionTokenCodec: { issue: async () => ({ token: "raw-token", tokenDigest: "digest-token" }), digest: async () => "digest-token" },
    },
  };
};

describe("userLogin", () => {
  it("rejects unknown email while doing a null-hash verification", async () => {
    const fixture = makePorts(null, false);
    await expect(userLogin({ email: "missing@example.com", password: "password", timestamp }, fixture.ports)).resolves.toEqual({
      outcome: "invalid_credentials",
    });
    expect(fixture.verifyInputs).toEqual([null]);
  });

  it("rejects a wrong password without creating a session", async () => {
    const fixture = makePorts({ user, passwordHash: "stored" }, false);
    await expect(userLogin({ email: user.email, password: "wrong", timestamp }, fixture.ports)).resolves.toEqual({ outcome: "invalid_credentials" });
    expect(fixture.sessions).toHaveLength(0);
  });

  it("creates a digest-only seven-day session for valid credentials", async () => {
    const fixture = makePorts({ user, passwordHash: "stored" }, true);
    const result = await userLogin({ email: user.email, password: "correct", timestamp }, fixture.ports);
    expect(result).toEqual({ outcome: "authenticated", token: "raw-token", user, expiresAt: "2027-01-03T00:00:00.000Z" });
    expect(fixture.sessions).toEqual([{ tokenDigest: "digest-token", userId: user.id, createdAt: timestamp, expiresAt: "2027-01-03T00:00:00.000Z" }]);
    expect(JSON.stringify(fixture.sessions)).not.toContain("raw-token");
  });

  it("rejects a malformed email", async () => {
    const fixture = makePorts({ user, passwordHash: "stored" }, true);
    await expect(userLogin({ email: "not-an-email", password: "correct", timestamp }, fixture.ports)).resolves.toEqual({ outcome: "invalid_credentials" });
  });
});
