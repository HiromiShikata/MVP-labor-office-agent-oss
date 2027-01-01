import { fetchJson } from "../../../../api/api-client";
import { toListQueryString } from "../../../../navigation/list-query";
import type { AuditEventListResponse } from "../../domain/types";

export async function fetchAuditEvents(limit: number, offset: number): Promise<AuditEventListResponse> {
  const response = await fetchJson<unknown>(`/api/audit-events${toListQueryString({ limit, offset })}`);
  if (typeof response !== "object" || response === null || !Array.isArray((response as { events?: unknown }).events)) {
    throw new Error("Invalid audit event response");
  }
  return response as AuditEventListResponse;
}
