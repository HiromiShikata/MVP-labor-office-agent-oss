import { describe, expect, it, vi } from "vitest";
import type { EvidenceListCriteria, EvidenceRecord, EvidenceRepository } from "./adapter-interface/repository/evidence-repository";
import { evidenceList } from "./evidence-list";

const evidence: EvidenceRecord[] = [
  {
    id: "evidence-1",
    kind: "law",
    title: "Labor Standards Act",
    locator: "Article 1",
    sourceUrl: "https://example.test/labor-standards-act",
    sourceVersion: "2026-07-17",
    effectiveOn: "2026-07-17",
  },
];

function repository(): EvidenceRepository {
  return {
    list: vi.fn().mockResolvedValue({ records: evidence, total: 7 }),
    find: vi.fn(),
    search: vi.fn(),
    findByIds: vi.fn(),
  };
}

describe("evidenceList", () => {
  it("returns domain evidence records and the unpaged total", async () => {
    const evidenceRepository = repository();

    await expect(evidenceList({ query: "leave", kind: "law", limit: 20, offset: 0 }, { repository: evidenceRepository })).resolves.toEqual({
      outcome: "success",
      evidence,
      total: 7,
    });
    expect(evidenceRepository.list).toHaveBeenCalledWith({ query: "leave", kind: "law", limit: 20, offset: 0 });
  });

  it.each([
    { query: "", kind: null, limit: 1, offset: 0 },
    { query: "overtime", kind: "guidance", limit: 100, offset: 20 },
  ] satisfies EvidenceListCriteria[])("passes $query and pagination criteria to the repository", async (criteria) => {
    const evidenceRepository = repository();
    await evidenceList(criteria, { repository: evidenceRepository });
    expect(evidenceRepository.list).toHaveBeenCalledWith(criteria);
  });
});
