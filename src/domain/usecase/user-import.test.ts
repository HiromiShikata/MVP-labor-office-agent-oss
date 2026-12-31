import { describe, expect, it } from "vitest";
import type { InitialPasswordGenerator } from "./adapter-interface/initial-password-generator";
import type { PasswordHasher } from "./adapter-interface/password-hasher";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import type { RoleRepository } from "./adapter-interface/repository/role-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { importUsers } from "./user-import";

describe("importUsers", () => {
  it("rejects an empty CSV file", async () => {
    const ports = {
      userRepository: {} as UserRepository,
      roleRepository: {} as RoleRepository,
      importRepository: {} as ImportRepository,
      passwordHasher: {} as PasswordHasher,
      initialPasswordGenerator: {} as InitialPasswordGenerator,
    };
    await expect(
      importUsers(
        ports,
        {
          actor: { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" },
          actorScopes: [],
          actorOperations: [{ operation: "user-manage", visibility: "tenant" }],
          csv: "",
          confirm: true,
        },
        "2026-12-28T00:00:00.000Z",
        () => "id-a",
      ),
    ).resolves.toEqual({ ok: false, error: "empty_file" });
  });
});
