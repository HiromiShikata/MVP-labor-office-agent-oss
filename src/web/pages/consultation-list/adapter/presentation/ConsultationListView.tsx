import { Badge } from "../../../../components/ui/badge";
import { Icon, reasonIconName } from "../../../../components/ui/icon";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "../../../../components/ui/table";
import { Pagination, SearchBox } from "../../../shared";
import { reasonLabel } from "../../domain/reason-label";
import type { ConsultationListRecord } from "../../domain/types";

function formatJapanDateTime(value: string) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("ja-JP", {
      timeZone: "Asia/Tokyo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(new Date(value))
      .map((part) => [part.type, part.value]),
  );
  return `${parts.year}/${parts.month}/${parts.day} ${parts.hour}:${parts.minute}`;
}
export function ConsultationStatusBadge({ status }: { status: string }) {
  const automatic = status === "auto_answered";
  return (
    <Badge
      className={automatic ? "bg-[var(--color-info-background)] text-[var(--color-info)]" : "bg-[var(--color-warning-background)] text-[var(--color-warning)]"}
    >
      <Icon name={automatic ? "automatic" : "pending"} className="size-3" />
      {automatic ? (
        <>
          <span className="md:hidden whitespace-nowrap">自動回答済み</span>
          <span className="hidden whitespace-nowrap md:inline">AI が自動回答済み</span>
        </>
      ) : (
        <>
          <span className="md:hidden whitespace-nowrap">確認待ち</span>
          <span className="hidden whitespace-nowrap md:inline">社労士の確認待ち</span>
        </>
      )}
    </Badge>
  );
}
function ConsultationReasonBadges({ record }: { record: ConsultationListRecord }) {
  return (
    <div className="flex flex-wrap gap-1">
      {record.reasons?.map((reason) => (
        <Badge
          className="h-auto max-w-full break-all whitespace-normal bg-[var(--color-warning-background)] text-[var(--color-warning)] md:h-5 md:max-w-none md:whitespace-nowrap"
          data-testid="reason-badge"
          key={reason}
        >
          <Icon name={reasonIconName(reason)} className="size-3" />
          {reasonLabel(reason, record.evidenceCount, record.createdAt)}
        </Badge>
      ))}
    </div>
  );
}
export function ConsultationListView({
  records,
  query,
  onQueryChange,
  offset,
  limit,
  total,
  onOffsetChange,
}: {
  records: ConsultationListRecord[];
  query: string;
  onQueryChange: (value: string) => void;
  offset: number;
  limit: number;
  total: number;
  onOffsetChange: (offset: number) => void;
}) {
  return (
    <>
      <SearchBox value={query} onChange={onQueryChange} />
      {
        <>
          <div className="overflow-hidden rounded-lg border border-[var(--color-border)] bg-[var(--color-card)]">
            <Table className="table-fixed md:table-auto">
              <TableHeader>
                <TableRow>
                  <TableHead className="hidden whitespace-nowrap md:table-cell">受付日時</TableHead>
                  <TableHead className="whitespace-nowrap">顧問先 / 件名</TableHead>
                  <TableHead className="hidden whitespace-nowrap md:table-cell">分類</TableHead>
                  <TableHead className="w-[96px] whitespace-nowrap md:w-auto">状態</TableHead>
                  <TableHead className="hidden whitespace-nowrap md:table-cell">理由</TableHead>
                  <TableHead className="hidden whitespace-nowrap md:table-cell">確信度</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {records.length === 0 ? (
                  <TableRow>
                    <TableCell data-testid="empty-state" colSpan={6} className="py-10 text-center">
                      相談はありません
                    </TableCell>
                  </TableRow>
                ) : null}
                {records.map((record) => (
                  <TableRow data-testid="row" key={record.id}>
                    <TableCell className="hidden md:table-cell">{formatJapanDateTime(record.createdAt)}</TableCell>
                    <TableCell>
                      <a className="font-medium underline" href={`/admin/consultations/${record.id}?clientId=${encodeURIComponent(record.clientId)}`}>
                        {record.subject ?? record.question}
                      </a>
                      <div className="text-[var(--color-muted-foreground)]">{record.clientName ?? record.clientId}</div>
                      <div className="md:hidden mt-2 flex flex-wrap gap-1">
                        <ConsultationReasonBadges record={record} />
                      </div>
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{record.topic ?? ""}</TableCell>
                    <TableCell className="p-2 pr-[6px] md:p-2">
                      <ConsultationStatusBadge status={record.status} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">
                      <ConsultationReasonBadges record={record} />
                    </TableCell>
                    <TableCell className="hidden md:table-cell">{record.confidence === undefined ? "" : `${Math.round(record.confidence * 100)}%`}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <Pagination offset={offset} limit={limit} total={total} onChange={onOffsetChange} />
        </>
      }
    </>
  );
}
