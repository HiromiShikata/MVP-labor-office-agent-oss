import type { AuditEventRecord } from "../../domain/types";

const jstFormatter = new Intl.DateTimeFormat("ja-JP", {
  timeZone: "Asia/Tokyo",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

const actionLabels: Record<string, string> = {
  "tenant.data.export": "データを取り出す",
};

export const formatOccurredAtJst = (occurredAt: string): string => {
  const date = new Date(occurredAt);
  return Number.isNaN(date.getTime()) ? occurredAt : jstFormatter.format(date);
};

export const describeAuditAction = (event: Pick<AuditEventRecord, "action">): string => actionLabels[event.action] ?? event.action;

export const isSuccessfulStatus = (status: number): boolean => status >= 200 && status < 300;
