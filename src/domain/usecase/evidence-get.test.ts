import { describe, expect, it, vi } from "vitest";
import type { EvidenceRecord, EvidenceRepository } from "./adapter-interface/repository/evidence-repository";
import { evidenceGet } from "./evidence-get";

const record: EvidenceRecord = {
  id: "evidence-1",
  kind: "law",
  title: "Labor Standards Act",
  locator: "Article 1",
  sourceUrl: "https://example.test/labor-standards-act",
  sourceVersion: "2026-07-17",
  effectiveOn: "2026-07-17",
  body: "Working conditions must meet the minimum standards.",
};

describe("evidenceGet", () => {
  it.each([
    { found: record, expected: { outcome: "found", evidence: record } },
    { found: null, expected: { outcome: "not_found" } },
  ])("returns the repository result as a domain outcome", async ({ found, expected }) => {
    const repository: EvidenceRepository = { search: vi.fn(), findByIds: vi.fn(), list: vi.fn(), find: vi.fn().mockResolvedValue(found) };
    await expect(evidenceGet({ id: "evidence-1" }, { repository })).resolves.toEqual(expected);
    expect(repository.find).toHaveBeenCalledWith("evidence-1");
  });
});
