import { describe, expect, it, vi } from "vitest";
import type { ClientRecord, ClientRepository } from "./adapter-interface/repository/client-repository";
import { clientGet } from "./client-get";

const client: ClientRecord = {
  id: "client-1",
  name: "Alpha Foods",
  prefecture: "千葉県",
  municipality: "勝浦市",
  industry: "食品",
  employeeBand: "1-10",
};

describe("clientGet", () => {
  it("returns the domain client record when the repository finds it", async () => {
    const repository: ClientRepository = { findTenantIdByClientId: vi.fn(), list: vi.fn(), find: vi.fn().mockResolvedValue(client) };

    await expect(clientGet({ id: client.id }, { repository })).resolves.toEqual({ outcome: "found", client });
  });

  it("returns a typed not-found result without a bare string error", async () => {
    const repository: ClientRepository = { findTenantIdByClientId: vi.fn(), list: vi.fn(), find: vi.fn().mockResolvedValue(null) };

    await expect(clientGet({ id: "missing" }, { repository })).resolves.toEqual({ outcome: "not_found" });
  });
});
