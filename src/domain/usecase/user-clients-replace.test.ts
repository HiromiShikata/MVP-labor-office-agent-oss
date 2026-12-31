import { describe, expect, it } from "vitest";
import type { ClientRepository } from "./adapter-interface/repository/client-repository";
import type { UserClientRepository } from "./adapter-interface/repository/user-client-repository";
import type { UserRepository } from "./adapter-interface/repository/user-repository";
import { replaceUserClients } from "./user-clients-replace";

describe("replaceUserClients", () => {
  it("replaces client assignments and rejects another tenant", async () => {
    const userRepository = {
      findByIdInTenant: async () => ({ id: "user-a", tenantId: "tenant-a", email: "a@example.com", role: null, createdAt: "2026-12-27T00:00:00.000Z" }),
    } as unknown as UserRepository;
    const clientRepository = { findTenantIdByClientId: async (id: string) => (id === "client-a" ? "tenant-a" : "tenant-b") } as unknown as ClientRepository;
    const userClientRepository = { replaceClientIdsForUser: async () => undefined } as unknown as UserClientRepository;
    await expect(
      replaceUserClients({ userRepository, clientRepository, userClientRepository }, { tenantId: "tenant-a", userId: "user-a", clientIds: ["client-a"] }),
    ).resolves.toEqual({ ok: true, clientIds: ["client-a"] });
    await expect(
      replaceUserClients({ userRepository, clientRepository, userClientRepository }, { tenantId: "tenant-a", userId: "user-a", clientIds: ["client-b"] }),
    ).resolves.toEqual({ ok: false, error: "client_not_found" });
  });
});
