import type { AiUsageRecord, AiUsageRecordRepository } from "./adapter-interface/repository/ai-usage-record-repository";

export async function aiUsageRecordList(
  input: { tenantId: string; clientIds: readonly string[] | null; limit: number; offset: number },
  ports: { repository: AiUsageRecordRepository },
): Promise<{ ok: true; records: AiUsageRecord[] } | { ok: false; error: "invalid_pagination" }> {
  if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > 100 || !Number.isInteger(input.offset) || input.offset < 0)
    return { ok: false, error: "invalid_pagination" };
  if (input.clientIds !== null && input.clientIds.length === 0) return { ok: true, records: [] };
  return { ok: true, records: await ports.repository.listByTenant(input) };
}
