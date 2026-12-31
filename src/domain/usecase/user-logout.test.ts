import { describe, expect, it } from "vitest";
import { userLogout } from "./user-logout";

describe("userLogout", () => {
  it("deletes the digest for a token and treats unknown tokens as a no-op", async () => {
    const deleted: string[] = [];
    const ports = {
      sessionRepository: {
        create: async () => undefined,
        findByTokenDigest: async () => null,
        deleteByTokenDigest: async (digest: string) => {
          deleted.push(digest);
        },
      },
      sessionTokenCodec: { issue: async () => ({ token: "", tokenDigest: "" }), digest: async (token: string) => `digest:${token}` },
    };
    await expect(userLogout({ token: "raw-token" }, ports)).resolves.toBeUndefined();
    expect(deleted).toEqual(["digest:raw-token"]);
  });
});
