import { describe, expect, it } from "vitest";
import type { AiUsageRecord, AiUsageRecordRepository } from "./adapter-interface/repository/ai-usage-record-repository";
import { aiUsageRecordList } from "./ai-usage-record-list";

const record: AiUsageRecord = {
  id: "run-1",
  consultationId: null,
  procedureCaseId: "procedure-1",
  clientId: "client-a",
  task: "procedure-draft",
  model: "model-test",
  decision: "draft",
  confidence: 0.9,
  createdAt: "2026-12-27T00:00:00.000Z",
};

describe("aiUsageRecordList", () => {
  it.each([
    { name: "a limit of zero", limit: 0, offset: 0 },
    { name: "a limit over 100", limit: 101, offset: 0 },
    { name: "a fractional limit", limit: 1.5, offset: 0 },
    { name: "a negative offset", limit: 10, offset: -1 },
    { name: "a non-integer offset", limit: 10, offset: Number.NaN },
  ])("rejects $name without querying", async ({ limit, offset }) => {
    let queried = false;
    const repository: AiUsageRecordRepository = {
      listByTenant: async () => {
        queried = true;
        return [];
      },
    };
    const result = await aiUsageRecordList({ tenantId: "tenant-a", clientIds: null, limit, offset }, { repository });
    expect(result).toEqual({ ok: false, error: "invalid_pagination" });
    expect(queried).toBe(false);
  });

  it("returns no records without querying when the actor sees no client", async () => {
    let queried = false;
    const repository: AiUsageRecordRepository = {
      listByTenant: async () => {
        queried = true;
        return [record];
      },
    };
    const result = await aiUsageRecordList({ tenantId: "tenant-a", clientIds: [], limit: 10, offset: 0 }, { repository });
    expect(result).toEqual({ ok: true, records: [] });
    expect(queried).toBe(false);
  });

  it.each([
    { name: "every tenant client", clientIds: null, limit: 50, offset: 0 },
    { name: "the viewable clients", clientIds: ["client-a"], limit: 1, offset: 1 },
  ])("passes $name and the page to the repository", async ({ clientIds, limit, offset }) => {
    const calls: unknown[] = [];
    const repository: AiUsageRecordRepository = {
      listByTenant: async (input) => {
        calls.push(input);
        return [record];
      },
    };
    const result = await aiUsageRecordList({ tenantId: "tenant-a", clientIds, limit, offset }, { repository });
    expect(result).toEqual({ ok: true, records: [record] });
    expect(calls).toEqual([{ tenantId: "tenant-a", clientIds, limit, offset }]);
  });
});
