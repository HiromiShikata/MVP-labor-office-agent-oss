import { describe, expect, it } from "vitest";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import { importClients } from "./client-import";

describe("importClients", () => {
  it("rejects an empty CSV file", async () => {
    const importRepository = {} as ImportRepository;
    await expect(
      importClients(
        { importRepository },
        {
          actor: { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" },
          actorScopes: [],
          actorOperations: [{ operation: "client-and-employee-register", visibility: "viewable-organizations" }],
          csv: "",
          confirm: true,
        },
        "2026-12-28T00:00:00.000Z",
        () => "id-a",
      ),
    ).resolves.toEqual({ ok: false, error: "empty_file" });
  });
});
