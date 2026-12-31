import { describe, expect, it } from "vitest";
import type { ImportRepository } from "./adapter-interface/repository/import-repository";
import { importOrganizations } from "./organization-import";

describe("importOrganizations", () => {
  it("rejects an empty CSV file", async () => {
    const importRepository = {
      listDepartmentsInTenant: async () => [],
      listClientsInTenant: async () => [],
      commitOrganizationImport: async () => undefined,
    } as unknown as ImportRepository;
    await expect(
      importOrganizations(
        { importRepository },
        {
          actor: { id: "owner-a", tenantId: "tenant-a", email: "owner@example.com", role: "Owner", createdAt: "2026-12-27T00:00:00.000Z" },
          actorScopes: [],
          actorOperations: [{ operation: "organization-manage", visibility: "tenant" }],
          csv: "",
          confirm: true,
        },
        "2026-12-28T00:00:00.000Z",
        () => "id-a",
      ),
    ).resolves.toEqual({ ok: false, error: "empty_file" });
  });
});
