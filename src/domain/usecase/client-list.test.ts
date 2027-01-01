import { describe, expect, it, vi } from "vitest";
import type { ClientRecord, ClientRepository } from "./adapter-interface/repository/client-repository";
import { clientList } from "./client-list";

const clients: ClientRecord[] = [
  { id: "client-1", name: "Alpha Foods", prefecture: "千葉県", municipality: "勝浦市", industry: "食品", employeeBand: "1-10" },
  { id: "client-2", name: "Beta Works", prefecture: "東京都", municipality: "千代田区", industry: "製造", employeeBand: "11-50" },
  { id: "client-3", name: "Gamma Foods", prefecture: "千葉県", municipality: "市原市", industry: "食品", employeeBand: "51-100" },
];

function repository(): ClientRepository {
  return {
    findTenantIdByClientId: vi.fn(),
    list: vi.fn().mockResolvedValue({ records: clients.slice(0, 2), total: clients.length }),
    find: vi.fn(),
  };
}

describe("clientList", () => {
  it("returns a typed page and total from the client repository", async () => {
    const clientRepository = repository();
    const result = await clientList({ query: "food", limit: 2, offset: 0 }, { repository: clientRepository });

    expect(result).toEqual({ outcome: "success", clients: clients.slice(0, 2), total: 3 });
    expect(clientRepository.list).toHaveBeenCalledWith({ query: "food", limit: 2, offset: 0 });
  });

  it.each([
    { input: { query: "ALPHA", limit: 20, offset: 0 }, expected: { query: "ALPHA", limit: 20, offset: 0 } },
    { input: { query: "", limit: 1, offset: 2 }, expected: { query: "", limit: 1, offset: 2 } },
  ])("passes list criteria without changing the domain result type", async ({ input, expected }) => {
    const clientRepository = repository();
    await clientList(input, { repository: clientRepository });

    expect(clientRepository.list).toHaveBeenCalledWith(expected);
  });
});
