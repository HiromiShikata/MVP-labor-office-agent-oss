import { Button } from "../../../../components/ui/button";
import { Card } from "../../../../components/ui/card";
import { StateMessage } from "../../../shared";
import type { AuditEventRecord } from "../../domain/types";
import { describeAuditAction, formatOccurredAtJst, isSuccessfulStatus } from "./formatAuditEvent";

export type AuditLogViewState = { status: "loading" } | { status: "error" } | { status: "ready"; events: AuditEventRecord[] };

export function AuditLogView({
  state,
  offset,
  limit,
  onOffsetChange,
}: {
  state: AuditLogViewState;
  offset: number;
  limit: number;
  onOffsetChange: (offset: number) => void;
}) {
  if (state.status === "loading") return <StateMessage state="loading-state">読み込み中</StateMessage>;
  if (state.status === "error") return <StateMessage state="error-state">監査ログを読み込めません。時間をおいてから開き直してください</StateMessage>;
  const { events } = state;
  if (events.length === 0) {
    return (
      <StateMessage state="empty-state">
        {offset === 0 ? "監査ログはまだありません" : "このページに監査ログはありません。前のページに戻ってください"}
      </StateMessage>
    );
  }
  const hasNextPage = events.length === limit;
  return (
    <Card className="flex flex-col gap-4 p-4 md:p-6">
      <ul aria-label="監査ログ" className="flex flex-col divide-y divide-[var(--color-border)]">
        <li
          className="hidden grid-cols-[170px_1fr_1.4fr_1.4fr_90px] gap-4 pb-2 text-sm font-medium text-[var(--color-muted-foreground)] md:grid"
          aria-hidden="true"
        >
          <span>日時（JST）</span>
          <span>操作者</span>
          <span>操作</span>
          <span>対象</span>
          <span>結果</span>
        </li>
        {events.map((event) => (
          <li key={event.id} className="grid gap-1 py-3 md:grid-cols-[170px_1fr_1.4fr_1.4fr_90px] md:items-center md:gap-4 md:text-sm">
            <span className="text-sm text-[var(--color-muted-foreground)]">{formatOccurredAtJst(event.occurredAt)}</span>
            <span className="break-all font-medium">{event.actorUserId}</span>
            <span className="break-all">{describeAuditAction(event)}</span>
            <span className="break-all">{event.targetPath}</span>
            <span>{isSuccessfulStatus(event.status) ? `成功（${event.status}）` : `失敗（${event.status}）`}</span>
          </li>
        ))}
      </ul>
      <nav aria-label="ページ送り" className="flex items-center justify-between gap-3">
        <Button variant="outline" disabled={offset === 0} onClick={() => onOffsetChange(Math.max(0, offset - limit))}>
          前へ
        </Button>
        <span className="text-sm text-[var(--color-muted-foreground)]">{`${offset + 1} 件目から ${offset + events.length} 件目`}</span>
        <Button variant="outline" disabled={!hasNextPage} onClick={() => onOffsetChange(offset + limit)}>
          次へ
        </Button>
      </nav>
    </Card>
  );
}
